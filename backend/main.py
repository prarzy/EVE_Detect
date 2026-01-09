import os
import json
import base64
from fastapi import FastAPI, HTTPException, UploadFile, File, Depends, Header
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import OAuth2PasswordRequestForm
from pydantic import BaseModel, EmailStr
from typing import List, Optional
from huggingface_hub import InferenceClient
from dotenv import load_dotenv
from io import BytesIO
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc, text
from datetime import timedelta, datetime, timezone

from predict import predict_cancer
from database import get_db, init_db
from models import User, Prediction, ChatHistory, UserProfile
from auth import (
    get_password_hash,
    verify_password,
    create_access_token,
    get_current_active_user,
    get_optional_user,
    ACCESS_TOKEN_EXPIRE_MINUTES
)

load_dotenv()
HF_TOKEN = os.getenv("HF_TOKEN")
# Gemma-2-9b is one of the best performing open models for medical logic
MODEL_ID = "google/gemma-2-9b-it" 

client = InferenceClient(api_key=HF_TOKEN)

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # widen during development to avoid origin mismatches
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["*"],
)

# Pydantic models for requests/responses
class UserCreate(BaseModel):
    email: EmailStr
    username: str
    password: str
    full_name: Optional[str] = None

class UserResponse(BaseModel):
    id: int
    email: str
    username: str
    full_name: Optional[str]
    is_verified: bool
    
    class Config:
        from_attributes = True

class Token(BaseModel):
    access_token: str
    token_type: str
    user: UserResponse

class ChatMessage(BaseModel):
    role: str
    content: str

class ChatRequest(BaseModel):
    message: str
    history: Optional[List[ChatMessage]] = []

# ==========================================
# STARTUP EVENT - Initialize Database
# ==========================================
@app.on_event("startup")
async def startup_event():
    """Initialize database on startup"""
    await init_db()
    print("✅ Database initialized successfully")

# ==========================================
# AUTHENTICATION ENDPOINTS
# ==========================================
@app.post("/signup", response_model=Token)
async def signup(user_data: UserCreate, db: AsyncSession = Depends(get_db)):
    """Register a new user"""
    # Check if email exists
    result = await db.execute(select(User).where(User.email == user_data.email))
    if result.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="Email already registered")
    
    # Check if username exists
    result = await db.execute(select(User).where(User.username == user_data.username))
    if result.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="Username already taken")
    
    # Create new user
    new_user = User(
        email=user_data.email,
        username=user_data.username,
        hashed_password=get_password_hash(user_data.password),
        full_name=user_data.full_name,
        is_verified=True  # Auto-verify for now, add email verification later
    )
    
    db.add(new_user)
    await db.commit()
    await db.refresh(new_user)
    
    # Create access token
    access_token = create_access_token(
        data={"sub": str(new_user.id)},
        expires_delta=timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    )
    
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": new_user
    }


@app.post("/login", response_model=Token)
async def login(
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: AsyncSession = Depends(get_db)
):
    """Login with email/username and password"""
    # Try to find user by email or username
    result = await db.execute(
        select(User).where(
            (User.email == form_data.username) | (User.username == form_data.username)
        )
    )
    user = result.scalar_one_or_none()
    
    if not user or not verify_password(form_data.password, user.hashed_password):
        raise HTTPException(
            status_code=401,
            detail="Incorrect email/username or password"
        )
    
    if not user.is_active:
        raise HTTPException(status_code=400, detail="Inactive user")
    
    # Create access token
    access_token = create_access_token(
        data={"sub": str(user.id)},
        expires_delta=timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    )
    
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": user
    }


@app.get("/me", response_model=UserResponse)
async def get_current_user_info(current_user: User = Depends(get_current_active_user)):
    """Get current user information"""
    return current_user


# ==========================================
# CHAT ENDPOINT (with history saving)
# ==========================================

@app.post("/chat")
async def chat_with_eve(
    request: ChatRequest,
    authorization: Optional[str] = Header(None),
    db: AsyncSession = Depends(get_db)
):
    try:
        # Get optional user (None if not authenticated, for trial users)
        current_user = await get_optional_user(authorization, db)
        
        # Fetch user's prediction history for personalized context (only if logged in)
        prediction_context = ""
        if current_user:
            result = await db.execute(
                select(Prediction)
                .where(Prediction.user_id == current_user.id)
                .order_by(desc(Prediction.created_at))
                .limit(10)  # Get last 10 predictions
            )
            predictions = result.scalars().all()
            
            # Build context about user's previous results
            if predictions:
                prediction_context = "\n\nUSER'S RECENT CANCER SCREENING RESULTS:\n"
                for pred in predictions:
                    prediction_context += f"- {pred.cancer_type.upper()}: {pred.prediction} (confidence: {pred.confidence:.1f}%, date: {pred.created_at.strftime('%Y-%m-%d')})\n"
                prediction_context += "\nYou can reference these results when the user asks about them. Provide personalized insights based on their screening history."
        
        messages = [
            {
                "role": "system", 
                "content": (
                    "You are EVE, a specialized medical risk assistant focusing ONLY on cancer risks, "
                    "lifestyle correlations, and genetic markers. "
                    "TOPIC RESTRICTION: If the user asks about anything unrelated to cancer, "
                    "oncology, or medical health risks, you must politely state: 'I can only "
                    "assist with questions regarding cancer risk and related health factors.' "
                    "STRICT RULE: Keep responses concise (4-5 lines max). "
                    "Be empathetic and always include a brief medical disclaimer."
                    + prediction_context
                )
            }
        ]
        
        for msg in request.history:
            role = "assistant" if msg.role in ["model", "ai", "assistant"] else "user"
            messages.append({"role": role, "content": msg.content})
            
        messages.append({"role": "user", "content": request.message})

        response = client.chat.completions.create(
            model=MODEL_ID,
            messages=messages,
            max_tokens=150,
            temperature=0.5,
        )
        
        ai_response = response.choices[0].message.content
        
        # Save chat history to database (only if user is logged in)
        if current_user:
            user_msg = ChatHistory(user_id=current_user.id, role="user", content=request.message)
            ai_msg = ChatHistory(user_id=current_user.id, role="assistant", content=ai_response)
            
            db.add(user_msg)
            db.add(ai_msg)
            await db.commit()

        return {"response": ai_response}

    except Exception as e:
        error_str = str(e)
        print(f"Detailed Error: {error_str}")
        
        if "503" in error_str or "loading" in error_str.lower():
            raise HTTPException(status_code=503, detail="EVE is warming up. Please try again in 30 seconds.")
            
        raise HTTPException(status_code=500, detail="Internal Server Error")

@app.post("/predict/{cancer_type}")
async def predict_image(
    cancer_type: str,
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Predict cancer from uploaded image and save to database
    """
    try:
        # Validate cancer type
        valid_types = ["breast", "cervical", "lung"]
        if cancer_type not in valid_types:
            raise HTTPException(
                status_code=400, 
                detail=f"Invalid cancer type. Must be one of: {valid_types}"
            )
        
        # Validate file type
        if not file.content_type.startswith("image/"):
            raise HTTPException(
                status_code=400,
                detail="File must be an image (PNG, JPG, JPEG, BMP)"
            )
        
        # Read image bytes
        image_bytes = await file.read()
        image_io = BytesIO(image_bytes)
        
        # Get prediction
        result = predict_cancer(cancer_type, image_io)
        
        # Save prediction to database (with image)
        prediction = Prediction(
            user_id=current_user.id,
            cancer_type=cancer_type,
            prediction=result["prediction"],
            confidence=result["confidence"],
            raw_score=result.get("raw_score"),
            probabilities=json.dumps(result.get("probabilities")) if result.get("probabilities") else None,
            image_data=image_bytes,  # Store image
            image_filename=file.filename,
            image_content_type=file.content_type
        )
        
        db.add(prediction)
        await db.commit()
        await db.refresh(prediction)
        
        result["cancer_type"] = cancer_type
        result["prediction_id"] = prediction.id
        
        return result
        
    except FileNotFoundError as e:
        raise HTTPException(
            status_code=503,
            detail=str(e)
        )
    except ValueError as e:
        raise HTTPException(
            status_code=400,
            detail=str(e)
        )
    except Exception as e:
        print(f"Prediction Error: {str(e)}")
        raise HTTPException(
            status_code=500,
            detail=f"Prediction failed: {str(e)}"
        )


# ==========================================
# HISTORY ENDPOINTS
# ==========================================
@app.get("/history/predictions")
async def get_prediction_history(
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db),
    limit: int = 50,
    include_images: bool = True  # Add parameter to optionally exclude images
):
    """Get user's prediction history. Returns empty list on error to avoid 500s."""
    print(f"📊 GET /history/predictions - User: {current_user.id}, Limit: {limit}, Include Images: {include_images}")
    try:
        has_deleted_at = False
        try:
            check = await db.execute(text("SELECT 1 FROM information_schema.columns WHERE table_name='predictions' AND column_name='deleted_at'"))
            has_deleted_at = check.scalar() is not None
        except Exception:
            has_deleted_at = False

        if has_deleted_at:
            result = await db.execute(
                select(Prediction)
                .where(
                    Prediction.user_id == current_user.id,
                    Prediction.deleted_at.is_(None)
                )
                .order_by(desc(Prediction.created_at))
                .limit(limit)
            )
        else:
            result = await db.execute(
                select(Prediction)
                .where(Prediction.user_id == current_user.id)
                .order_by(desc(Prediction.created_at))
                .limit(limit)
            )
        predictions = result.scalars().all()

        print(f"Found {len(predictions)} predictions for user {current_user.id}")

        def compute_binary_band(score: float) -> str:
            margin = abs(score - 0.50)
            if margin < 0.10:
                return "low"
            if margin < 0.25:
                return "moderate"
            return "high"

        history = []
        for pred in predictions:
            confidence_band = None
            confidence_note = None

            if pred.cancer_type in ["breast", "cervical"]:
                score = None
                if pred.raw_score is not None:
                    score = float(pred.raw_score)
                else:
                    conf_frac = float(pred.confidence) / 100.0
                    if str(pred.prediction).lower() in ["abnormal", "malignant"]:
                        score = conf_frac
                    else:
                        score = 1.0 - conf_frac
                confidence_band = compute_binary_band(score)
                direction = "above" if score >= 0.50 else "below"
                if abs(score - 0.50) < 0.10:
                    band_text = "close to the threshold—interpret cautiously"
                elif abs(score - 0.50) < 0.25:
                    band_text = "moderately separated from the threshold"
                else:
                    band_text = "clearly separated from the threshold"
                confidence_note = f"Score is {direction} the decision threshold and {band_text}."
            elif pred.cancer_type == "lung" and pred.probabilities:
                try:
                    probs = json.loads(pred.probabilities)
                    sorted_items = sorted(probs.items(), key=lambda kv: kv[1], reverse=True)
                    sep = float(sorted_items[0][1] - sorted_items[1][1]) if len(sorted_items) >= 2 else 0.0
                    if sep < 0.10:
                        confidence_band = "low"
                    elif sep < 0.25:
                        confidence_band = "moderate"
                    else:
                        confidence_band = "high"
                    confidence_note = (
                        "Confidence reflects separation between the predicted class and alternatives; "
                        "a higher percentage indicates clearer distinction."
                    )
                except Exception:
                    pass

            pred_dict = {
                "id": pred.id,
                "cancer_type": pred.cancer_type,
                "prediction": pred.prediction,
                "confidence": pred.confidence,
                "created_at": pred.created_at.isoformat() if pred.created_at else None,
                "confidence_band": confidence_band,
                "confidence_note": confidence_note,
            }
            
            # Only include images if requested (for detail view, not list view)
            if include_images and pred.image_data:
                pred_dict["image"] = base64.b64encode(pred.image_data).decode('utf-8')
                pred_dict["image_content_type"] = pred.image_content_type
            
            history.append(pred_dict)

        print(f"Returning {len(history)} predictions in response")
        return {"predictions": history}
    except Exception as e:
        print(f"/history/predictions error: {e}")
        return {"predictions": []}

@app.delete("/history/predictions/{prediction_id}")
async def delete_prediction_history_item(
    prediction_id: int,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db),
):
    """Delete a single prediction history entry owned by the current user."""
    result = await db.execute(
        select(Prediction).where(
            Prediction.id == prediction_id,
            Prediction.user_id == current_user.id,
        )
    )
    pred = result.scalar_one_or_none()
    if not pred:
        raise HTTPException(status_code=404, detail="Prediction not found")
    # Soft delete: mark deleted_at
    # Decide soft vs hard delete based on schema
    has_deleted_at = False
    try:
        check = await db.execute(text("SELECT 1 FROM information_schema.columns WHERE table_name='predictions' AND column_name='deleted_at'"))
        has_deleted_at = check.scalar() is not None
    except Exception:
        has_deleted_at = False

    if has_deleted_at:
        pred.deleted_at = datetime.now(timezone.utc)
        await db.commit()
        return {"status": "deleted", "id": prediction_id, "deleted_at": pred.deleted_at.isoformat()}
    else:
        await db.delete(pred)
        await db.commit()
        await db.flush()
        print(f"Hard deleted prediction {prediction_id}")
        return {"status": "deleted", "id": prediction_id}

@app.post("/history/predictions/{prediction_id}/restore")
async def restore_prediction_history_item(
    prediction_id: int,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db),
):
    """Restore a soft-deleted prediction within 1 day."""
    result = await db.execute(
        select(Prediction).where(
            Prediction.id == prediction_id,
            Prediction.user_id == current_user.id,
        )
    )
    pred = result.scalar_one_or_none()
    if not pred:
        raise HTTPException(status_code=404, detail="Prediction not found")
    # Ensure soft-delete column exists
    has_deleted_at = False
    try:
        check = await db.execute(text("SELECT 1 FROM information_schema.columns WHERE table_name='predictions' AND column_name='deleted_at'"))
        has_deleted_at = check.scalar() is not None
    except Exception:
        has_deleted_at = False
    if not has_deleted_at:
        raise HTTPException(status_code=400, detail="Soft delete not available (schema not migrated)")
    if pred.deleted_at is None:
        raise HTTPException(status_code=400, detail="Prediction is not deleted")

    now = datetime.now(timezone.utc)
    if (now - pred.deleted_at) > timedelta(days=1):
        raise HTTPException(status_code=400, detail="Restore window (1 day) has expired")

    pred.deleted_at = None
    await db.commit()
    return {"status": "restored", "id": prediction_id}


@app.get("/history/chat")
async def get_chat_history(
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db),
    limit: int = 100
):
    """Get user's chat history. Returns empty list on error to avoid 500s."""
    try:
        result = await db.execute(
            select(ChatHistory)
            .where(ChatHistory.user_id == current_user.id)
            .order_by(desc(ChatHistory.created_at))
            .limit(limit)
        )
        chats = result.scalars().all()

        history = [
            {
                "id": chat.id,
                "role": chat.role,
                "content": chat.content,
                "created_at": chat.created_at.isoformat() if chat.created_at else None
            }
            for chat in reversed(list(chats))
        ]

        return {"chat_history": history}
    except Exception as e:
        print(f"/history/chat error: {e}")
        return {"chat_history": []}


# ==========================================
# USER PROFILE AVATAR ENDPOINTS
# ==========================================

@app.get("/me/avatar")
async def get_my_avatar(current_user: User = Depends(get_current_active_user), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(UserProfile).where(UserProfile.user_id == current_user.id))
    profile = result.scalar_one_or_none()
    if not profile or not profile.avatar_image_data:
        return {"avatar": None}
    encoded = base64.b64encode(profile.avatar_image_data).decode("utf-8")
    return {"avatar": encoded, "content_type": profile.avatar_content_type}


@app.post("/me/avatar")
async def upload_my_avatar(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    data = await file.read()
    # Upsert profile
    result = await db.execute(select(UserProfile).where(UserProfile.user_id == current_user.id))
    profile = result.scalar_one_or_none()
    if profile:
        profile.avatar_image_data = data
        profile.avatar_content_type = file.content_type
    else:
        profile = UserProfile(user_id=current_user.id, avatar_image_data=data, avatar_content_type=file.content_type)
        db.add(profile)
    await db.commit()
    return {"status": "ok"}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
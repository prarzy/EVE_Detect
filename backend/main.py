import os
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List, Optional
from huggingface_hub import InferenceClient
from dotenv import load_dotenv

load_dotenv()
HF_TOKEN = os.getenv("HF_TOKEN")
# Gemma-2-9b is one of the best performing open models for medical logic
MODEL_ID = "google/gemma-2-9b-it" 

client = InferenceClient(api_key=HF_TOKEN)

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], 
    allow_methods=["*"],
    allow_headers=["*"],
)

class ChatMessage(BaseModel):
    role: str
    content: str

class ChatRequest(BaseModel):
    message: str
    history: Optional[List[ChatMessage]] = []

@app.post("/chat")
async def chat_with_eve(request: ChatRequest):
    try:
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
            max_tokens=150,  # Reduced tokens to force brevity (~100-120 words)
            temperature=0.5, # Lower temperature makes the model more focused/less rambling
        )

        return {"response": response.choices[0].message.content}

    except Exception as e:
        error_str = str(e)
        print(f"Detailed Error: {error_str}")
        
        if "503" in error_str or "loading" in error_str.lower():
            raise HTTPException(status_code=503, detail="EVE is warming up. Please try again in 30 seconds.")
            
        raise HTTPException(status_code=500, detail="Internal Server Error")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
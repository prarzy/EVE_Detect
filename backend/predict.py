"""
Cancer Detection Prediction Module
Handles image preprocessing and predictions for breast, cervical, and lung cancer models.
"""

import numpy as np
from pathlib import Path
from PIL import Image
import tensorflow as tf
from tensorflow.keras.models import load_model
from typing import Tuple, Union
from io import BytesIO

try:
    import cv2
except ImportError:
    cv2 = None

try:
    # Optional imports for feature-extractor fallback
    from tensorflow.keras.applications import MobileNetV2
    from tensorflow.keras.applications.mobilenet_v2 import preprocess_input as mobilenet_v2_preprocess
except Exception:  # pragma: no cover
    MobileNetV2 = None
    mobilenet_v2_preprocess = None

# Configuration
IMG_SIZE = 224
MODELS_DIR = Path(__file__).parent / "models"

# Model paths
BREAST_MODEL_PATH = MODELS_DIR / "breast_cancer_model.h5"
LUNG_MODEL_PATH = MODELS_DIR / "lung_cancer_model.h5"
CERVICAL_MODEL_PATH = MODELS_DIR / "cervical_cancer_model.h5"

# Class labels
LUNG_CLASSES = [
    "Lung-Benign_Tissue",
    "Lung_Adenocarcinoma", 
    "Lung_Squamous_Cell_Carcinoma"
]

# Model cache
_models = {}


def _binary_rationale(condition_name: str, label: str, pred_score: float, confidence_pct: float) -> str:
    """Create an easy-to-read rationale for binary predictions.
    condition_name: e.g., "Cervical" or "Breast".
    label: "Normal"/"Abnormal" or "Benign"/"Malignant".
    pred_score: raw sigmoid score in [0,1].
    confidence_pct: final confidence percent for the chosen class.
    """
    margin = abs(pred_score - 0.50)
    band = "high" if margin >= 0.35 else ("moderate" if margin >= 0.15 else "low")
    if label.lower() in ("normal", "benign"):
        implication = "patterns consistent with normal/benign cytology"
    else:
        implication = "patterns that may indicate atypical/abnormal cytology"
    return (
        f"Result: {label}. The model produced a score of {pred_score:.3f} on a 0–1 scale "
        f"(decision threshold = 0.50). Confidence is {confidence_pct:.1f}% ({band}). "
        f"This suggests {implication}. "
        f"Please correlate with clinical history and other tests; consider follow-up if symptoms persist. "
        f"{condition_name} screening result is decision-support, not a diagnosis."
    )

def _confidence_note(label: str, pred_score: float) -> str:
    """Short note explaining confidence in plain language."""
    margin = abs(pred_score - 0.50)
    direction = "above" if pred_score >= 0.50 else "below"
    if margin < 0.10:
        band = "close to the threshold—interpret cautiously"
    elif margin < 0.25:
        band = "moderately separated from the threshold"
    else:
        band = "clearly separated from the threshold"
    return f"Score is {direction} the decision threshold and {band}."

def _confidence_band_binary(pred_score: float) -> str:
    """Return 'low' | 'moderate' | 'high' based on distance from 0.50."""
    margin = abs(pred_score - 0.50)
    if margin < 0.10:
        return "low"
    if margin < 0.25:
        return "moderate"
    return "high"


# ==========================================
# IMAGE VALIDATION FUNCTIONS
# ==========================================

def analyze_confidence(score: float, num_classes: int = 2) -> str:
    """
    Analyze prediction confidence score with class-aware thresholds.
    
    Binary (2 classes):
    - > 0.95: Suspiciously high
    - 0.75-0.95: High confidence
    - 0.55-0.75: Medium confidence
    - 0.45-0.55: Low confidence
    - < 0.45: Very low confidence
    
    Multi-class (3+ classes):
    - > 0.90: Suspiciously high (harder to achieve in multi-class)
    - 0.65-0.90: High confidence
    - 0.50-0.65: Medium confidence
    - 0.40-0.50: Low confidence
    - < 0.40: Very low confidence (below random + margin)
    """
    if num_classes == 2:
        # Binary classification thresholds
        if score > 0.95:
            return "suspicious"
        elif score >= 0.75:
            return "high"
        elif score >= 0.55:
            return "medium"
        elif score >= 0.45:
            return "low"
        else:
            return "very_low"
    else:
        # Multi-class thresholds (adjusted for random baseline of ~1/num_classes)
        random_baseline = 1.0 / num_classes
        
        if score > 0.90:
            return "suspicious"
        elif score >= 0.65:
            return "high"
        elif score >= 0.50:
            return "medium"
        elif score >= max(0.40, random_baseline + 0.05):
            return "low"
        else:
            return "very_low"


def check_prediction_pattern(score: float) -> dict:
    """Check for suspicious prediction patterns."""
    is_extreme = score > 0.95 or score < 0.05
    is_very_uncertain = 0.45 <= score <= 0.55
    
    return {
        "is_extreme": is_extreme,
        "is_very_uncertain": is_very_uncertain,
        "needs_additional_check": is_extreme or is_very_uncertain
    }


def check_histopathology_characteristics(hsv, img_array) -> dict:
    """Quick check for H&E staining patterns."""
    h, s, v = hsv[:,:,0], hsv[:,:,1], hsv[:,:,2]
    
    # Purple mask (hematoxylin - nuclei)
    purple_mask = ((h > 135) & (h < 145)) & (s > 20)
    
    # Pink mask (eosin - cytoplasm)
    pink_mask = (((h < 10) | (h > 170)) & (s > 20))
    
    purple_ratio = np.mean(purple_mask)
    pink_ratio = np.mean(pink_mask)
    he_ratio = purple_ratio + pink_ratio
    
    # Check texture
    gray = cv2.cvtColor(img_array, cv2.COLOR_RGB2GRAY)
    texture_variance = np.var(gray)
    
    # Check brightness
    mean_brightness = np.mean(v)
    
    has_he_staining = he_ratio > 0.25
    has_good_texture = texture_variance > 400
    has_good_brightness = 50 < mean_brightness < 200
    
    score = (
        (he_ratio / 0.5) * 0.5 +
        (min(texture_variance / 1000, 1.0)) * 0.3 +
        (1.0 if has_good_brightness else 0.0) * 0.2
    )
    
    has_characteristics = has_he_staining and has_good_texture
    
    reason = f"H&E staining: {he_ratio:.2%}, Texture: {texture_variance:.0f}"
    if not has_he_staining:
        reason += " - Missing pink/purple staining"
    if not has_good_texture:
        reason += " - Low texture detail"
    
    return {
        "has_medical_characteristics": has_characteristics,
        "reason": reason,
        "score": float(score),
        "details": {
            "he_staining_ratio": float(he_ratio),
            "texture_variance": float(texture_variance),
            "mean_brightness": float(mean_brightness)
        }
    }


def check_cytology_characteristics(hsv, img_array) -> dict:
    """Quick check for Pap stain patterns."""
    h, s, v = hsv[:,:,0], hsv[:,:,1], hsv[:,:,2]
    
    # Blue-green mask (nuclei in Pap stain)
    blue_green_mask = ((h > 80) & (h < 130)) & (s > 25)
    
    # Pink mask (cytoplasm)
    pink_mask = (((h < 10) | (h > 170)) & (s > 25))
    
    blue_green_ratio = np.mean(blue_green_mask)
    pink_ratio = np.mean(pink_mask)
    pap_ratio = blue_green_ratio + pink_ratio
    
    # Texture check
    gray = cv2.cvtColor(img_array, cv2.COLOR_RGB2GRAY)
    texture_variance = np.var(gray)
    
    # Brightness check
    mean_brightness = np.mean(v)
    
    has_pap_staining = pap_ratio > 0.2
    has_good_texture = texture_variance > 300
    has_good_brightness = 50 < mean_brightness < 200
    
    score = (
        (pap_ratio / 0.4) * 0.5 +
        (min(texture_variance / 800, 1.0)) * 0.3 +
        (1.0 if has_good_brightness else 0.0) * 0.2
    )
    
    has_characteristics = has_pap_staining and has_good_texture
    
    reason = f"Pap staining: {pap_ratio:.2%}, Texture: {texture_variance:.0f}"
    if not has_pap_staining:
        reason += " - Missing blue-green/pink staining"
    if not has_good_texture:
        reason += " - Low texture detail"
    
    return {
        "has_medical_characteristics": has_characteristics,
        "reason": reason,
        "score": float(score),
        "details": {
            "pap_staining_ratio": float(pap_ratio),
            "texture_variance": float(texture_variance),
            "mean_brightness": float(mean_brightness)
        }
    }


def quick_image_validation(image_bytes: bytes, cancer_type: str) -> dict:
    """Quick check for basic medical image characteristics."""
    if cv2 is None:
        # If cv2 not available, skip validation
        return {
            "has_medical_characteristics": True,
            "reason": "Validation skipped (OpenCV not available)",
            "score": 1.0
        }
    
    try:
        img = Image.open(BytesIO(image_bytes))
        img_array = np.array(img)
        
        # Check if grayscale
        if len(img_array.shape) == 2:
            return {
                "has_medical_characteristics": False,
                "reason": "Image is grayscale - medical microscopy images should be color",
                "score": 0.0
            }
        
        # Convert to HSV
        hsv = cv2.cvtColor(img_array, cv2.COLOR_RGB2HSV)
        
        if cancer_type in ['breast', 'lung']:
            return check_histopathology_characteristics(hsv, img_array)
        elif cancer_type == 'cervical':
            return check_cytology_characteristics(hsv, img_array)
        else:
            return {
                "has_medical_characteristics": True,
                "reason": "Unknown cancer type",
                "score": 1.0
            }
    except Exception as e:
        return {
            "has_medical_characteristics": True,
            "reason": f"Validation error: {str(e)}",
            "score": 1.0
        }


def validate_prediction_quality(
    image_bytes: bytes, 
    prediction_score: float,
    cancer_type: str,
    num_classes: int = 2
) -> dict:
    """
    Multi-factor validation combining confidence and image characteristics.
    
    Args:
        image_bytes: Raw image bytes
        prediction_score: Confidence score (0-1)
        cancer_type: 'breast', 'lung', or 'cervical'
        num_classes: Number of classes (2 for binary, 3 for lung)
    """
    warnings = []
    flags = []
    
    # Factor 1: Confidence analysis
    confidence_flag = analyze_confidence(prediction_score, num_classes)
    
    # Factor 2: Image characteristic check
    image_check = quick_image_validation(image_bytes, cancer_type)
    
    # Factor 3: Prediction pattern
    pattern_check = check_prediction_pattern(prediction_score)
    
    # Combine factors
    if not image_check["has_medical_characteristics"]:
        warnings.append("Image may not be a medical microscopy image")
        flags.append("non_medical_image")
    
    if confidence_flag == "suspicious":
        warnings.append("Prediction confidence is unusually extreme")
        flags.append("extreme_confidence")
    
    if confidence_flag == "low" or confidence_flag == "very_low":
        warnings.append("Low confidence - image quality may be poor or unclear")
    
    # Determine overall validity
    is_likely_valid = (
        image_check["has_medical_characteristics"] and 
        confidence_flag != "suspicious"
    )
    
    # Generate recommendation
    if not is_likely_valid:
        recommendation = "⚠️ This image may not be suitable for analysis. Please ensure you're uploading the correct type of medical image."
    elif confidence_flag == "low" or confidence_flag == "very_low":
        recommendation = "⚠️ Low confidence result. Consider consulting a medical professional for proper diagnosis."
    else:
        recommendation = "Result generated. Always consult a healthcare professional for medical decisions."
    
    return {
        "is_likely_valid": is_likely_valid,
        "confidence_flag": confidence_flag,
        "warnings": warnings,
        "recommendation": recommendation,
        "image_characteristics": image_check
    }


def load_cancer_model(model_type: str):
    """
    Lazy load models to save memory.
    """
    if model_type in _models:
        return _models[model_type]
    
    model_paths = {
        "breast": BREAST_MODEL_PATH,
        "lung": LUNG_MODEL_PATH,
        "cervical": CERVICAL_MODEL_PATH
    }
    
    if model_type not in model_paths:
        raise ValueError(f"Invalid model type: {model_type}")
    
    model_path = model_paths[model_type]
    
    if not model_path.exists():
        raise FileNotFoundError(
            f"Model file not found: {model_path}. "
            f"Please place the trained model in the models/ directory."
        )
    
    _models[model_type] = load_model(model_path)
    return _models[model_type]


def preprocess_image_basic(image_io, size: Tuple[int, int], channels: int = 3) -> np.ndarray:
    """Generic image preprocessing to a given size/channel, normalized to [0,1]."""
    img = Image.open(image_io)
    if channels == 1:
        img = img.convert('L')
    else:
        img = img.convert('RGB')
    img = img.resize(size)
    arr = np.array(img)
    if channels == 1 and arr.ndim == 2:
        arr = np.expand_dims(arr, axis=-1)
    arr = arr.astype('float32') / 255.0
    arr = np.expand_dims(arr, axis=0)
    return arr

def preprocess_image(image_io) -> np.ndarray:
    """
    Default preprocessing for 224x224 RGB models.
    """
    return preprocess_image_basic(image_io, (IMG_SIZE, IMG_SIZE), 3)


def predict_breast(image_bytes: bytes) -> dict:
    """
    Predict breast cancer (binary: benign vs malignant).
    Returns: {"prediction": str, "confidence": float, "validation": dict}
    """
    model = load_cancer_model("breast")
    
    # Detect expected input shape from the model
    raw_shape: Union[Tuple, None] = getattr(model, 'input_shape', None)
    input_shape = raw_shape
    try:
        if hasattr(raw_shape, 'as_list'):
            input_shape = tuple(raw_shape.as_list())
    except Exception:
        input_shape = raw_shape
    
    # Extract dimensions (None, H, W, C)
    if isinstance(input_shape, tuple) and len(input_shape) == 4 and isinstance(input_shape[1], int):
        H, W, C = input_shape[1] or IMG_SIZE, input_shape[2] or IMG_SIZE, input_shape[3] or 3
        img_array = preprocess_image_basic(image_bytes, (W, H), C)
    else:
        # Fallback to default
        img_array = preprocess_image(image_bytes)
    
    pred_score = model.predict(img_array, verbose=0)[0][0]
    
    if pred_score > 0.5:
        label = "Malignant"
        confidence = float(pred_score)
    else:
        label = "Benign"
        confidence = float(1 - pred_score)
    
    # Validate prediction quality (binary classification)
    validation = validate_prediction_quality(image_bytes, confidence, 'breast', num_classes=2)
    
    # Add validation info to explanation
    base_explanation = _binary_rationale("Breast", label, float(pred_score), confidence * 100.0)
    validation_note = f" [Validation: {validation['confidence_flag']} confidence quality]"
    
    return {
        "prediction": label,
        "confidence": confidence * 100.0,
        "raw_score": float(pred_score),
        "explanation": base_explanation + validation_note,
        "confidence_note": _confidence_note(label, float(pred_score)),
        "confidence_band": _confidence_band_binary(float(pred_score)),
        "validation": validation,
    }


def predict_cervical(image_bytes: bytes) -> dict:
    """
    Predict cervical cancer (binary: normal vs abnormal).
    Returns: {"prediction": str, "confidence": float}
    """
    model = load_cancer_model("cervical")

    # Determine expected input, normalizing nested tuple cases like ((None,7,7,1280),)
    raw_shape: Union[Tuple, None] = getattr(model, 'input_shape', None)
    input_shape = raw_shape
    try:
        if hasattr(raw_shape, 'as_list'):
            input_shape = tuple(raw_shape.as_list())
    except Exception:
        input_shape = raw_shape
    if isinstance(input_shape, (list, tuple)) and len(input_shape) == 1 and isinstance(input_shape[0], (list, tuple)):
        input_shape = tuple(input_shape[0])
    # Standard case: (None, H, W, C)
    try:
        if isinstance(input_shape, tuple) and len(input_shape) == 4 and isinstance(input_shape[1], int):
            H, W, C = input_shape[1] or IMG_SIZE, input_shape[2] or IMG_SIZE, input_shape[3] or 3
            img_array = preprocess_image_basic(image_bytes, (W, H), C)
            pred_score = model.predict(img_array, verbose=0)[0][0]
        # Feature-map case: expects (None, 7, 7, 1280)
        elif (
            isinstance(input_shape, tuple)
            and len(input_shape) == 4
            and input_shape[1:] == (7, 7, 1280)
            and MobileNetV2 is not None
        ):
            # Generate MobileNetV2 feature maps and feed into the loaded head
            base = MobileNetV2(include_top=False, weights='imagenet', input_shape=(224, 224, 3))
            img = Image.open(image_bytes).convert('RGB').resize((224, 224))
            x = np.array(img).astype('float32')
            x = np.expand_dims(x, axis=0)
            x = mobilenet_v2_preprocess(x)
            feats = base.predict(x, verbose=0)  # (1, 7, 7, 1280)
            try:
                y = model.predict(feats, verbose=0)
                pred_score = float(y[0][0])
            except Exception as e1:
                try:
                    # Some models saved with a single-input list signature require list input
                    y = model.predict([feats], verbose=0)
                    pred_score = float(y[0][0])
                except Exception as e2:
                    # Final fallback: rebuild a composed model without the original InputLayer
                    from tensorflow.keras import Model
                    from tensorflow.keras.layers import InputLayer
                    z = base.output
                    for lyr in model.layers:
                        if isinstance(lyr, InputLayer):
                            continue
                        z = lyr(z)
                    composed = Model(inputs=base.input, outputs=z)
                    y = composed.predict(x, verbose=0)
                    pred_score = float(y[0][0])
        else:
            # Fallback to default preprocessing
            img_array = preprocess_image(image_bytes)
            pred_score = model.predict(img_array, verbose=0)[0][0]
    except Exception as e:
        # Surface a clear error to the client for easier debugging
        raise ValueError(f"Model input mismatch: expected {input_shape}, error: {e}")
    
    if pred_score > 0.5:
        label = "Abnormal"
        confidence = float(pred_score)
    else:
        label = "Normal"
        confidence = float(1 - pred_score)
    
    # Validate prediction quality (binary classification)
    validation = validate_prediction_quality(image_bytes, confidence, 'cervical', num_classes=2)
    
    # Add validation info to explanation
    base_explanation = _binary_rationale("Cervical", label, float(pred_score), confidence * 100.0)
    validation_note = f" [Validation: {validation['confidence_flag']} confidence quality]"
    
    return {
        "prediction": label,
        "confidence": confidence * 100.0,
        "raw_score": float(pred_score),
        "explanation": base_explanation + validation_note,
        "confidence_note": _confidence_note(label, float(pred_score)),
        "confidence_band": _confidence_band_binary(float(pred_score)),
        "validation": validation,
    }


def predict_lung(image_bytes: bytes) -> dict:
    """
    Predict lung cancer (3-class: benign, adenocarcinoma, squamous cell carcinoma).
    Returns: {"prediction": str, "confidence": float, "probabilities": dict}
    """
    model = load_cancer_model("lung")
    
    # Detect expected input shape from the model
    raw_shape: Union[Tuple, None] = getattr(model, 'input_shape', None)
    input_shape = raw_shape
    try:
        if hasattr(raw_shape, 'as_list'):
            input_shape = tuple(raw_shape.as_list())
    except Exception:
        input_shape = raw_shape
    
    # Extract dimensions (None, H, W, C)
    if isinstance(input_shape, tuple) and len(input_shape) == 4 and isinstance(input_shape[1], int):
        H, W, C = input_shape[1] or IMG_SIZE, input_shape[2] or IMG_SIZE, input_shape[3] or 3
        img_array = preprocess_image_basic(image_bytes, (W, H), C)
    else:
        # Fallback to default
        img_array = preprocess_image(image_bytes)
    
    predictions = model.predict(img_array, verbose=0)[0]
    predicted_idx = np.argmax(predictions)
    predicted_label = LUNG_CLASSES[predicted_idx]
    confidence = float(predictions[predicted_idx])
    
    # Create probability distribution for all classes
    probabilities = {
        LUNG_CLASSES[i]: float(predictions[i]) 
        for i in range(len(LUNG_CLASSES))
    }
    
    # Sort classes for a concise summary
    top = sorted(probabilities.items(), key=lambda kv: kv[1], reverse=True)
    top_summary = ", ".join([f"{k.replace('_',' ')}: {v*100:.1f}%" for k, v in top[:3]])
    # Band based on separation between top1 and top2
    sep = 0.0
    if len(top) >= 2:
        sep = float(top[0][1] - top[1][1])
    if sep < 0.10:
        band = "low"
    elif sep < 0.25:
        band = "moderate"
    else:
        band = "high"
    
    # Validate prediction quality (3-class classification)
    validation = validate_prediction_quality(image_bytes, confidence, 'lung', num_classes=3)
    
    # Add validation info to explanation
    base_explanation = (
        f"Result: {predicted_label}. Confidence {confidence*100.0:.1f}%. "
        f"Class probabilities (top): {top_summary}. "
        "This distribution shows how similar the image is to each class; please correlate with clinical findings."
    )
    validation_note = f" [Validation: {validation['confidence_flag']} confidence quality]"
    
    return {
        "prediction": predicted_label,
        "confidence": confidence * 100.0,
        "probabilities": probabilities,
        "explanation": base_explanation + validation_note,
        "confidence_note": (
            "Confidence reflects separation between the predicted class and alternatives; "
            "a higher percentage indicates clearer distinction."
        ),
        "confidence_band": band,
        "validation": validation,
    }


# Public API
PREDICTORS = {
    "breast": predict_breast,
    "cervical": predict_cervical,
    "lung": predict_lung
}


def predict_cancer(cancer_type: str, image_bytes: bytes) -> dict:
    """
    Main prediction interface.
    
    Args:
        cancer_type: One of "breast", "cervical", "lung"
        image_bytes: Image file bytes
        
    Returns:
        dict with prediction results
        
    Raises:
        ValueError: If cancer_type is invalid
        FileNotFoundError: If model file doesn't exist
    """
    if cancer_type not in PREDICTORS:
        raise ValueError(
            f"Invalid cancer type: {cancer_type}. "
            f"Must be one of: {list(PREDICTORS.keys())}"
        )
    
    predictor = PREDICTORS[cancer_type]
    return predictor(image_bytes)

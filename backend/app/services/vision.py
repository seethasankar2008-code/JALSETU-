from __future__ import annotations

import base64
import json
from pathlib import Path
from typing import Any

import cv2
import httpx
import numpy as np

from ..config import settings

SAFETY_LIMITATION_EN = (
    "CRITICAL SCIENTIFIC LIMITATION: A photograph alone cannot determine whether water is safe to drink. "
    "Visual inspection cannot detect invisible bacteria (e.g., E. coli, coliforms), viruses, dissolved chemicals, "
    "arsenic, fluoride, nitrates, or heavy metals. Always rely on accredited laboratory water-quality testing."
)
SAFETY_LIMITATION_TA = (
    "முக்கிய அறிவியல் வரம்பு: ஒரு புகைப்படத்தின் மூலம் மட்டும் குடிநீர் குடிக்கப் பாதுகாப்பானதா என்பதைத் தீர்மானிக்க முடியாது. "
    "கண்ணுக்குத் தெரியாத பாக்டீரியாக்கள் (உதா: E. coli, கோலிஃபார்ம்), வைரஸ்கள், கரைந்த வேதிப்பொருட்கள், ஆர்சனிக், "
    "ஃபுளோரைடு, நைட்ரேட் அல்லது கன உலோகங்களைக் காட்சி ஆய்வால் கண்டறிய முடியாது. குடிநீர் பாதுகாப்பை உறுதிப்படுத்த "
    "அங்கீகரிக்கப்பட்ட ஆய்வகப் பரிசோதனையை மட்டுமே சார்ந்திருங்கள்."
)


def analyze_image_opencv(image_path: Path) -> dict[str, Any]:
    """
    Executes REAL deterministic OpenCV pixel-feature extraction on the uploaded image.
    This is NOT a trained deep-learning classifier and MUST be labeled accurately as
    computer-vision feature screening (with confidence_score=None because no calibrated
    ML probability is produced).
    """
    img = cv2.imread(str(image_path))
    if img is None:
        return {
            "engine_type": "opencv_cv_features",
            "provider": "Local OpenCV (deterministic CV)",
            "model_name": "HSV/Lab Surface Indicator Screener",
            "model_version": f"opencv-{cv2.__version__}",
            "execution_status": "failed",
            "possible_category": None,
            "confidence_score": None,
            "indicators": [],
            "metrics": {},
            "preliminary_summary_en": "Image could not be decoded by OpenCV for pixel screening.",
            "preliminary_summary_ta": "படத்தை OpenCV மூலம் பகுப்பாய்வு செய்ய இயலவில்லை.",
            "limitations_en": SAFETY_LIMITATION_EN,
            "limitations_ta": SAFETY_LIMITATION_TA,
            "recommended_steps": ["Upload a valid JPG, PNG, or WebP photograph.", "Conduct field verification."],
            "error_message": "cv2.imread returned None",
        }

    # Resize while preserving aspect ratio for consistent contour/edge ratios
    h, w = img.shape[:2]
    max_dim = 640
    if max(h, w) > max_dim:
        scale = max_dim / max(h, w)
        img = cv2.resize(img, (int(w * scale), int(h * scale)), interpolation=cv2.INTER_AREA)

    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    total_px = float(img.shape[0] * img.shape[1])

    H, S, V = cv2.split(hsv)
    mean_sat = float(np.mean(S))
    mean_val = float(np.mean(V))

    # 1. Greenish/algal hue ratio (HSV H in 35..88, moderate+ saturation)
    green_mask = ((H >= 35) & (H <= 88) & (S >= 45) & (V >= 35))
    green_ratio = float(np.sum(green_mask)) / total_px

    # 2. Brownish/muddy discoloration ratio (HSV H in 8..28, S >= 45)
    brown_mask = ((H >= 8) & (H <= 28) & (S >= 45) & (V >= 30) & (V <= 220))
    brown_ratio = float(np.sum(brown_mask)) / total_px

    # 3. Very dark low-value surface ratio (potential organic/sewage/oil slick appearance)
    dark_mask = (V < 50)
    dark_ratio = float(np.sum(dark_mask)) / total_px

    # 4. Oil-like iridescence / high-hue-variance specular patch heuristic
    specular_mask = (V > 220) & (S < 35)
    specular_ratio = float(np.sum(specular_mask)) / total_px
    hue_std_mid = float(np.std(H[(V >= 40) & (V <= 220)])) if np.any((V >= 40) & (V <= 220)) else 0.0

    # 5. Edge / debris texture density using Canny + Laplacian variance
    blurred = cv2.GaussianBlur(gray, (5, 5), 0)
    edges = cv2.Canny(blurred, 65, 160)
    edge_density = float(np.sum(edges > 0)) / total_px
    sharpness_laplacian = float(cv2.Laplacian(gray, cv2.CV_64F).var())

    # 6. Blue/clear-like ratio (for transparent comparison, NEVER a safety claim!)
    blue_mask = ((H >= 90) & (H <= 130) & (S >= 30) & (V >= 60))
    blue_ratio = float(np.sum(blue_mask)) / total_px

    # 7. Bright white foam / scum patches
    foam_mask = (V > 205) & (S < 28)
    foam_ratio = float(np.sum(foam_mask)) / total_px

    indicators: list[dict[str, Any]] = []
    if green_ratio >= 0.18:
        indicators.append({
            "code": "possible_algae_tint",
            "label_en": "Elevated greenish surface tint (possible algae or vegetation)",
            "label_ta": "அதிகரித்த பச்சை நிறப் பரப்பு (பாசி அல்லது தாவரப் படலம் சாத்தியம்)",
            "measured_ratio_pct": round(green_ratio * 100, 1),
            "severity": "moderate" if green_ratio < 0.35 else "high",
        })
    if brown_ratio >= 0.20:
        indicators.append({
            "code": "turbidity_discoloration",
            "label_en": "Brownish/ochre discoloration (possible sediment or turbidity)",
            "label_ta": "பழுப்பு/மண் நிற மாற்றம் (வண்டல் அல்லது கலங்கல் தன்மை சாத்தியம்)",
            "measured_ratio_pct": round(brown_ratio * 100, 1),
            "severity": "moderate" if brown_ratio < 0.38 else "high",
        })
    if edge_density >= 0.085:
        indicators.append({
            "code": "surface_clutter_edges",
            "label_en": "High edge/contour density (possible floating waste or debris)",
            "label_ta": "அதிக விளிம்பு/உருவ அடர்த்தி (மிதக்கும் கழிவுகள் சாத்தியம்)",
            "measured_ratio_pct": round(edge_density * 100, 1),
            "severity": "moderate" if edge_density < 0.14 else "high",
        })
    if dark_ratio >= 0.25 and specular_ratio >= 0.02 and hue_std_mid >= 28:
        indicators.append({
            "code": "oil_sheen_like",
            "label_en": "Dark patches with mixed hue variance/sheen (oil-like pattern possible)",
            "label_ta": "அடர் திட்டுகள் மற்றும் நிற மாறுபாடு (எண்ணெய் படலம் போன்ற தோற்றம் சாத்தியம்)",
            "measured_ratio_pct": round(dark_ratio * 100, 1),
            "severity": "high",
        })
    elif dark_ratio >= 0.32:
        indicators.append({
            "code": "dark_discoloration",
            "label_en": "Dark surface appearance (could be lighting/shadow or organic contamination)",
            "label_ta": "அடர் நிற மேற்பரப்பு (ஒளி/நிழல் அல்லது கரிம மாசுபாடு சாத்தியம்)",
            "measured_ratio_pct": round(dark_ratio * 100, 1),
            "severity": "moderate",
        })
    if foam_ratio >= 0.08:
        indicators.append({
            "code": "surface_foam_like",
            "label_en": "Bright low-saturation patches (possible surface foam, glare, or reflection)",
            "label_ta": "பிரகாசமான வெளிறிய திட்டுகள் (நுரை, ஒளிப் பிரதிபலிப்பு சாத்தியம்)",
            "measured_ratio_pct": round(foam_ratio * 100, 1),
            "severity": "low" if foam_ratio < 0.18 else "moderate",
        })

    # Determine coarse possible issue category from computed indicators
    if any(i["code"] == "oil_sheen_like" for i in indicators):
        possible_category = "surface_oil_or_industrial_pollution"
    elif any(i["code"] == "surface_clutter_edges" for i in indicators):
        possible_category = "floating_waste_or_visible_debris"
    elif any(i["code"] == "possible_algae_tint" for i in indicators):
        possible_category = "possible_algal_growth"
    elif any(i["code"] == "turbidity_discoloration" for i in indicators):
        possible_category = "possible_turbidity_or_discoloration"
    elif indicators:
        possible_category = "visual_anomaly_review_needed"
    else:
        possible_category = "no_strong_pixel_anomaly_detected"

    if indicators:
        summary_en = (
            f"OpenCV pixel screening detected {len(indicators)} visual indicator(s) requiring field verification "
            f"(green tint: {green_ratio*100:.1f}%, brown/sediment tint: {brown_ratio*100:.1f}%, "
            f"edge density: {edge_density*100:.1f}%). This is a deterministic screening signal, not a trained ML diagnosis."
        )
        summary_ta = (
            f"OpenCV படத் தன்மைப் பகுப்பாய்வு களச் சரிபார்ப்பு தேவைப்படும் {len(indicators)} காட்சி அறிகுறிகளைக் "
            f"கண்டறிந்துள்ளது (பச்சை நிறம்: {green_ratio*100:.1f}%, பழுப்பு/வண்டல் நிறம்: {brown_ratio*100:.1f}%, "
            f"விளிம்பு அடர்த்தி: {edge_density*100:.1f}%). இது கணிதவியல் திரையிடல் மட்டுமே; பயிற்சி பெற்ற இயந்திரக் கற்றல் நோய் கண்டறிதல் அல்ல."
        )
    else:
        summary_en = (
            "No strong color or edge-density anomaly crossed the OpenCV screening thresholds. "
            "This does NOT mean the water is clean or safe to drink—only a laboratory test can verify safety."
        )
        summary_ta = (
            "OpenCV திரையிடல் வரம்புகளைத் தாண்டிய வலுவான நிற அல்லது விளிம்பு மாறுபாடு கண்டறியப்படவில்லை. "
            "இதன் பொருள் நீர் தூய்மையானது அல்லது குடிக்கப் பாதுகாப்பானது என்பதல்ல—ஆய்வகப் பரிசோதனை மட்டுமே பாதுகாப்பை உறுதிப்படுத்தும்."
        )

    steps = [
        "Schedule a field inspection to verify site conditions in context (lighting, vegetation, shoreline).",
        "Collect a sterile water sample if drinking-water contamination or discharge is suspected.",
        "Test pH, turbidity, TDS, dissolved oxygen, and microbial indicators (coliform/E. coli) in an accredited lab.",
    ]

    return {
        "engine_type": "opencv_cv_features",
        "provider": "Local OpenCV (deterministic pixel screening)",
        "model_name": "HSV/Canny Surface Indicator Screener",
        "model_version": f"opencv-{cv2.__version__}",
        "execution_status": "executed",
        "possible_category": possible_category,
        "confidence_score": None,  # Honest: deterministic heuristics do not output calibrated ML probability
        "indicators": indicators,
        "metrics": {
            "width_px": w,
            "height_px": h,
            "green_tint_pct": round(green_ratio * 100, 2),
            "brown_discoloration_pct": round(brown_ratio * 100, 2),
            "dark_surface_pct": round(dark_ratio * 100, 2),
            "blue_tint_pct": round(blue_ratio * 100, 2),
            "foam_or_glare_pct": round(foam_ratio * 100, 2),
            "specular_pct": round(specular_ratio * 100, 2),
            "edge_density_pct": round(edge_density * 100, 2),
            "mean_saturation": round(mean_sat, 2),
            "mean_brightness": round(mean_val, 2),
            "hue_std_midtone": round(hue_std_mid, 2),
            "sharpness_laplacian": round(sharpness_laplacian, 1),
        },
        "preliminary_summary_en": summary_en,
        "preliminary_summary_ta": summary_ta,
        "limitations_en": (
            SAFETY_LIMITATION_EN
            + " Note: Lighting, shadows, camera white balance, and sky reflections strongly influence HSV/edge pixel metrics."
        ),
        "limitations_ta": (
            SAFETY_LIMITATION_TA
            + " குறிப்பு: வெளிச்சம், நிழல், கேமரா நிறச் சமநிலை மற்றும் வானப் பிரதிபலிப்பு ஆகியவை HSV/விளிம்பு அளவுகளைப் பாதிக்கக்கூடும்."
        ),
        "recommended_steps": steps,
        "error_message": None,
    }


def analyze_image_gemini_optional(image_path: Path, content_type: str) -> dict[str, Any]:
    """
    Optional genuine multimodal LLM vision call if GEMINI_API_KEY is configured.
    Returns an explicit 'unavailable' record if not configured — NEVER fabricates a result.
    """
    if not settings.GEMINI_API_KEY:
        return {
            "engine_type": "gemini_vision",
            "provider": "Google Gemini API",
            "model_name": settings.GEMINI_VISION_MODEL,
            "model_version": "unconfigured",
            "execution_status": "unavailable",
            "possible_category": None,
            "confidence_score": None,
            "indicators": [],
            "metrics": {},
            "preliminary_summary_en": (
                "Optional Gemini multimodal vision integration is not configured (GEMINI_API_KEY is missing). "
                "Local deterministic OpenCV pixel screening ran instead."
            ),
            "preliminary_summary_ta": (
                "விருப்பத்தேர்வு Gemini பார்வை AI சேவை கட்டமைக்கப்படவில்லை (GEMINI_API_KEY இல்லை). "
                "இதற்குப் பதிலாக உள்ளூர் OpenCV படத் திரையிடல் இயக்கப்பட்டது."
            ),
            "limitations_en": SAFETY_LIMITATION_EN,
            "limitations_ta": SAFETY_LIMITATION_TA,
            "recommended_steps": ["Configure GEMINI_API_KEY in .env to enable multimodal vision assessment."],
            "error_message": "GEMINI_API_KEY not configured",
        }

    try:
        b64_img = base64.b64encode(image_path.read_bytes()).decode("ascii")
        endpoint = (
            f"https://generativelanguage.googleapis.com/v1beta/models/"
            f"{settings.GEMINI_VISION_MODEL}:generateContent?key={settings.GEMINI_API_KEY}"
        )
        prompt = (
            "Analyze this water-related field photograph strictly for VISIBLE surface indicators "
            "(discoloration, floating waste, surface algae, oil-like sheen, turbidity-like appearance, sewage/foam). "
            "Never claim water is safe or unsafe to drink based on a photo. Respond strictly as JSON with keys: "
            "possible_category (string), indicators (array of {label_en, severity}), "
            "summary_en (string), summary_ta (natural Tamil string), recommended_steps (array of strings)."
        )
        payload = {
            "contents": [{
                "parts": [
                    {"text": prompt},
                    {"inline_data": {"mime_type": content_type or "image/jpeg", "data": b64_img}},
                ]
            }],
            "generationConfig": {"response_mime_type": "application/json", "temperature": 0.2},
        }
        with httpx.Client(timeout=25.0) as client:
            resp = client.post(endpoint, json=payload)
            resp.raise_for_status()
            data = resp.json()
        text = data["candidates"][0]["content"]["parts"][0]["text"]
        parsed = json.loads(text)
        return {
            "engine_type": "gemini_vision",
            "provider": "Google Gemini API",
            "model_name": settings.GEMINI_VISION_MODEL,
            "model_version": "v1beta",
            "execution_status": "executed",
            "possible_category": parsed.get("possible_category"),
            "confidence_score": None,
            "indicators": parsed.get("indicators", []),
            "metrics": {"api_http_status": resp.status_code},
            "preliminary_summary_en": parsed.get("summary_en", ""),
            "preliminary_summary_ta": parsed.get("summary_ta", ""),
            "limitations_en": SAFETY_LIMITATION_EN,
            "limitations_ta": SAFETY_LIMITATION_TA,
            "recommended_steps": parsed.get("recommended_steps", []),
            "error_message": None,
        }
    except Exception as exc:
        return {
            "engine_type": "gemini_vision",
            "provider": "Google Gemini API",
            "model_name": settings.GEMINI_VISION_MODEL,
            "model_version": "v1beta",
            "execution_status": "failed",
            "possible_category": None,
            "confidence_score": None,
            "indicators": [],
            "metrics": {},
            "preliminary_summary_en": "Gemini Vision call failed; local OpenCV screening remains available.",
            "preliminary_summary_ta": "Gemini பார்வை AI அழைப்பு தோல்வியடைந்தது; உள்ளூர் OpenCV திரையிடல் கிடைக்கிறது.",
            "limitations_en": SAFETY_LIMITATION_EN,
            "limitations_ta": SAFETY_LIMITATION_TA,
            "recommended_steps": ["Check network connectivity and GEMINI_API_KEY configuration."],
            "error_message": str(exc)[:400],
        }

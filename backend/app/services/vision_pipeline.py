from __future__ import annotations

from abc import ABC, abstractmethod
from pathlib import Path
from typing import Any

import cv2
import numpy as np

from .vision import (
    SAFETY_LIMITATION_EN,
    SAFETY_LIMITATION_TA,
    analyze_image_gemini_optional,
)

# ---------------------------------------------------------------------------
# Camera-based Water Quality Vision Intelligence Pipeline
# Reuses SAFETY_LIMITATION_* and optional Gemini hook from app.services.vision.
# Strictly avoids claiming RGB images measure NTU, pH, TDS, DO, heavy metals,
# or microbial contamination. Uses honest confidence_score=None for untrained
# rule-based prototype classification.
# ---------------------------------------------------------------------------

WATER_VISUAL_CLASSES = (
    "clear_looking_water",
    "cloudy_looking_water",
    "discoloured_water",
    "visible_suspended_particles",
    "algae_like_appearance",
)

MIN_IMAGE_DIM = 160
BLUR_REJECT_THRESHOLD = 35.0
BLUR_WARN_THRESHOLD = 75.0
DARK_REJECT_MEAN = 38.0
BRIGHT_REJECT_MEAN = 232.0
DARK_WARN_MEAN = 62.0
BRIGHT_WARN_MEAN = 212.0


def validate_image_quality(img_bgr: np.ndarray) -> dict[str, Any]:
    """
    Checks resolution, blur (Laplacian variance), exposure (mean luminance & clipping)
    before running classification. Returns accepted/warned/rejected status with
    actionable bilingual recapture guidance.
    """
    h, w = img_bgr.shape[:2]
    gray = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2GRAY)
    total_px = float(h * w)

    # Normalize size for consistent blur variance comparability across phone/desktop cameras
    eval_gray = gray
    if max(h, w) > 800:
        scale = 800.0 / max(h, w)
        eval_gray = cv2.resize(gray, (int(w * scale), int(h * scale)), interpolation=cv2.INTER_AREA)

    blur_var = float(cv2.Laplacian(eval_gray, cv2.CV_64F).var())
    mean_lum = float(np.mean(gray))
    std_lum = float(np.std(gray))
    clipped_shadow_pct = float(np.sum(gray <= 8)) / total_px * 100.0
    clipped_highlight_pct = float(np.sum(gray >= 247)) / total_px * 100.0

    issues: list[dict[str, str]] = []
    status = "pass"

    if w < MIN_IMAGE_DIM or h < MIN_IMAGE_DIM:
        status = "rejected"
        issues.append({
            "code": "low_resolution",
            "severity": "reject",
            "message_en": f"Image resolution ({w}x{h}) is too low for reliable feature extraction (minimum {MIN_IMAGE_DIM}x{MIN_IMAGE_DIM} px).",
            "message_ta": f"படத்தின் தெளிவுத்திறன் ({w}x{h}) பகுப்பாய்வுக்குப் போதாது (குறைந்தபட்சம் {MIN_IMAGE_DIM}x{MIN_IMAGE_DIM} பிக்சல் தேவை).",
            "guidance_en": "Move closer to the water container and capture at full camera resolution.",
            "guidance_ta": "நீர்க் கொள்கலனுக்கு அருகில் சென்று முழு கேமரா தெளிவுத்திறனில் படம் எடுக்கவும்.",
        })

    if blur_var < BLUR_REJECT_THRESHOLD:
        status = "rejected"
        issues.append({
            "code": "severe_blur",
            "severity": "reject",
            "message_en": f"Image appears severely blurry (Laplacian focus score: {blur_var:.1f}, threshold >= {BLUR_REJECT_THRESHOLD:.0f}).",
            "message_ta": f"படம் மிகவும் மங்கலாக உள்ளது (குவிய மதிப்பு: {blur_var:.1f}, குறைந்தது {BLUR_REJECT_THRESHOLD:.0f} தேவை).",
            "guidance_en": "Hold the camera steady, tap the sample container to focus, and avoid moving water ripples.",
            "guidance_ta": "கேமராவை அசையாமல் பிடித்து, கொள்கலனைத் தட்டி குவியம் (focus) செய்து மீண்டும் படம் எடுக்கவும்.",
        })
    elif blur_var < BLUR_WARN_THRESHOLD and status != "rejected":
        status = "warning"
        issues.append({
            "code": "mild_blur",
            "severity": "warning",
            "message_en": f"Image focus is soft (focus score: {blur_var:.1f}). Particle detection may be less reliable.",
            "message_ta": f"படக் குவியம் சிறிது குறைவாக உள்ளது (மதிப்பு: {blur_var:.1f}). நுண்ணிய துகள் கண்டறிதல் குறையக்கூடும்.",
            "guidance_en": "Retake with steadier framing if evaluating suspended particles.",
            "guidance_ta": "மிதக்கும் துகள்களைச் சரிபார்க்க அசையாமல் மீண்டும் படம் எடுத்தால் சிறப்பாக இருக்கும்.",
        })

    if mean_lum < DARK_REJECT_MEAN or clipped_shadow_pct > 62.0:
        status = "rejected"
        issues.append({
            "code": "underexposed",
            "severity": "reject",
            "message_en": f"Image is too dark / underexposed (brightness: {mean_lum:.1f}/255, shadow clip: {clipped_shadow_pct:.1f}%).",
            "message_ta": f"படம் மிகவும் இருட்டாக உள்ளது (பிரகாசம்: {mean_lum:.1f}/255, இருள் பகுதி: {clipped_shadow_pct:.1f}%).",
            "guidance_en": "Capture in diffused daylight or bright indirect indoor light against a plain white/light background.",
            "guidance_ta": "சீரான பகல் ஒளி அல்லது பிரகாசமான மறைமுக வெளிச்சத்தில், வெளிறிய/வெள்ளை பின்னணியில் படம் எடுக்கவும்.",
        })
    elif mean_lum < DARK_WARN_MEAN and status != "rejected":
        status = "warning"
        issues.append({
            "code": "dim_lighting",
            "severity": "warning",
            "message_en": f"Lighting is dim (brightness: {mean_lum:.1f}/255). Colour accuracy may shift.",
            "message_ta": f"வெளிச்சம் குறைவாக உள்ளது (பிரகாசம்: {mean_lum:.1f}/255). நிற அளவீடு மாறுபடலாம்.",
            "guidance_en": "Add indirect natural light to improve colour fidelity.",
            "guidance_ta": "சிறந்த நிறத் துல்லியத்திற்கு இயற்கையான வெளிச்சத்தில் படம் எடுக்கவும்.",
        })

    if mean_lum > BRIGHT_REJECT_MEAN or clipped_highlight_pct > 55.0:
        status = "rejected"
        issues.append({
            "code": "overexposed",
            "severity": "reject",
            "message_en": f"Image is overexposed / washed out (brightness: {mean_lum:.1f}/255, highlight clip: {clipped_highlight_pct:.1f}%).",
            "message_ta": f"படம் அதிக வெளிச்சத்தால் வெளிறிவிட்டது (பிரகாசம்: {mean_lum:.1f}/255, அதிக ஒளிப் பகுதி: {clipped_highlight_pct:.1f}%).",
            "guidance_en": "Turn off camera flash, avoid direct sunlight glare, and tilt slightly away from light reflections.",
            "guidance_ta": "கேமரா ஃபிளாஷை அணைத்து, நேரடி சூரிய ஒளிப் பிரதிபலிப்பைத் தவிர்த்துச் சற்று சாய்வாகப் படம் எடுக்கவும்.",
        })
    elif mean_lum > BRIGHT_WARN_MEAN and status != "rejected":
        status = "warning"
        issues.append({
            "code": "bright_glare",
            "severity": "warning",
            "message_en": f"Strong brightness/glare detected (brightness: {mean_lum:.1f}/255).",
            "message_ta": f"அதிக ஒளிப் பிரதிபலிப்பு உள்ளது (பிரகாசம்: {mean_lum:.1f}/255).",
            "guidance_en": "Shield the container from direct glare before recapturing.",
            "guidance_ta": "நேரடி ஒளிப் பிரதிபலிப்பை மறைத்துப் படம் எடுத்தால் சிறப்பாக இருக்கும்.",
        })

    return {
        "status": status,  # pass | warning | rejected
        "is_usable": status != "rejected",
        "metrics": {
            "width_px": w,
            "height_px": h,
            "blur_laplacian_var": round(blur_var, 2),
            "mean_luminance_0_255": round(mean_lum, 2),
            "luminance_std": round(std_lum, 2),
            "clipped_shadow_pct": round(clipped_shadow_pct, 2),
            "clipped_highlight_pct": round(clipped_highlight_pct, 2),
        },
        "issues": issues,
    }


def extract_visual_features(img_bgr: np.ndarray) -> dict[str, Any]:
    """
    Extracts genuine OpenCV colour (RGB, HSV, CIELAB), brightness/contrast, texture,
    visible particle speck count proxy, relative optical clarity indicator (NOT NTU!),
    and surface appearance features from the center-weighted sample region.
    """
    h, w = img_bgr.shape[:2]
    max_dim = 640
    if max(h, w) > max_dim:
        scale = max_dim / max(h, w)
        work = cv2.resize(img_bgr, (int(w * scale), int(h * scale)), interpolation=cv2.INTER_AREA)
    else:
        work = img_bgr.copy()

    # Center ROI (inner 70%) helps focus on water inside a sample container guide
    wh, ww = work.shape[:2]
    y0, y1 = int(wh * 0.15), int(wh * 0.85)
    x0, x1 = int(ww * 0.15), int(ww * 0.85)
    roi = work[y0:y1, x0:x1]
    if roi.size == 0:
        roi = work

    total_px = float(roi.shape[0] * roi.shape[1])

    # 1. RGB characteristics (OpenCV uses BGR)
    rgb = cv2.cvtColor(roi, cv2.COLOR_BGR2RGB)
    R, G, B = [ch.astype(np.float32) for ch in cv2.split(rgb)]
    r_mean, g_mean, b_mean = float(np.mean(R)), float(np.mean(G)), float(np.mean(B))
    r_std, g_std, b_std = float(np.std(R)), float(np.std(G)), float(np.std(B))
    rgb_sum = max(1.0, r_mean + g_mean + b_mean)
    dom_hex = f"#{int(round(r_mean)):02x}{int(round(g_mean)):02x}{int(round(b_mean)):02x}"

    # 2. HSV characteristics & hue masks
    hsv = cv2.cvtColor(roi, cv2.COLOR_BGR2HSV)
    H, S, V = cv2.split(hsv)
    green_mask = (H >= 35) & (H <= 88) & (S >= 42) & (V >= 35)
    brown_mask = (H >= 8) & (H <= 28) & (S >= 42) & (V >= 30) & (V <= 225)
    yellow_mask = (H >= 22) & (H <= 38) & (S >= 48) & (V >= 60)
    dark_mask = V < 55
    blue_mask = (H >= 90) & (H <= 130) & (S >= 28) & (V >= 60)
    glare_foam_mask = (V > 210) & (S < 28)

    green_pct = float(np.sum(green_mask)) / total_px * 100.0
    brown_pct = float(np.sum(brown_mask)) / total_px * 100.0
    yellow_pct = float(np.sum(yellow_mask)) / total_px * 100.0
    dark_pct = float(np.sum(dark_mask)) / total_px * 100.0
    blue_pct = float(np.sum(blue_mask)) / total_px * 100.0
    glare_foam_pct = float(np.sum(glare_foam_mask)) / total_px * 100.0

    # 3. CIELAB characteristics (OpenCV L:0..255, a:0..255 center=128, b:0..255 center=128)
    lab = cv2.cvtColor(roi, cv2.COLOR_BGR2LAB)
    L_ch, a_ch, b_ch = [ch.astype(np.float32) for ch in cv2.split(lab)]
    l_star_mean = float(np.mean(L_ch)) * (100.0 / 255.0)
    a_star_mean = float(np.mean(a_ch)) - 128.0  # negative=green, positive=red/magenta
    b_star_mean = float(np.mean(b_ch)) - 128.0  # positive=yellow/brown, negative=blue
    chroma_mean = float(np.sqrt(a_star_mean ** 2 + b_star_mean ** 2))

    # 4. Brightness & Contrast
    gray = cv2.cvtColor(roi, cv2.COLOR_BGR2GRAY).astype(np.float32)
    lum_mean = float(np.mean(gray))
    rms_contrast = float(np.std(gray))
    p5, p95 = float(np.percentile(gray, 5)), float(np.percentile(gray, 95))
    dynamic_range = p95 - p5
    g_min, g_max = float(np.min(gray)), float(np.max(gray))
    michelson_contrast = (g_max - g_min) / max(1.0, g_max + g_min)

    # 5. Texture features
    gray_u8 = gray.astype(np.uint8)
    lap_var = float(cv2.Laplacian(gray_u8, cv2.CV_64F).var())
    gx = cv2.Sobel(gray_u8, cv2.CV_32F, 1, 0, ksize=3)
    gy = cv2.Sobel(gray_u8, cv2.CV_32F, 0, 1, ksize=3)
    sobel_mean = float(np.mean(np.sqrt(gx * gx + gy * gy)))
    edges = cv2.Canny(cv2.GaussianBlur(gray_u8, (5, 5), 0), 60, 150)
    edge_density_pct = float(np.sum(edges > 0)) / total_px * 100.0
    hist = cv2.calcHist([gray_u8], [0], None, [256], [0, 256]).ravel()
    prob = hist / max(1.0, float(np.sum(hist)))
    prob_nz = prob[prob > 0]
    entropy_bits = float(-np.sum(prob_nz * np.log2(prob_nz)))

    # 6. Visible particle / speck proxy using morphological Black-Hat + Top-Hat
    # Detects small dark and bright point-like anomalies relative to local background.
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))
    blackhat = cv2.morphologyEx(gray_u8, cv2.MORPH_BLACKHAT, kernel)
    tophat = cv2.morphologyEx(gray_u8, cv2.MORPH_TOPHAT, kernel)
    speck_map = cv2.max(blackhat, tophat)
    _, speck_bin = cv2.threshold(speck_map, 32, 255, cv2.THRESH_BINARY)
    contours, _ = cv2.findContours(speck_bin, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    small_specks = [c for c in contours if 3.0 <= cv2.contourArea(c) <= 220.0]
    particle_count = len(small_specks)
    particles_per_100k_px = particle_count / (total_px / 100_000.0)
    particle_area_pct = sum(cv2.contourArea(c) for c in small_specks) / total_px * 100.0

    # 7. Surface appearance metrics
    midtone_mask = (V >= 40) & (V <= 220)
    hue_std_mid = float(np.std(H[midtone_mask])) if np.any(midtone_mask) else 0.0
    sheen_like = bool(dark_pct >= 20.0 and glare_foam_pct >= 2.0 and hue_std_mid >= 28.0)
    uniformity_score = max(0.0, min(100.0, 100.0 - (rms_contrast / 75.0) * 65.0))

    # 8. Relative optical clarity index (0..100, higher = visually clearer in RGB frame).
    # Explicitly NOT measured turbidity (NTU) — purely an optical screening heuristic!
    sat_penalty = min(45.0, (float(np.mean(S)) / 140.0) * 45.0)
    chroma_penalty = min(30.0, (chroma_mean / 35.0) * 30.0)
    particle_penalty = min(25.0, (particles_per_100k_px / 90.0) * 25.0)
    cloudiness_penalty = 14.0 if (float(np.mean(S)) < 38 and rms_contrast < 22 and l_star_mean < 78) else 0.0
    relative_clarity_idx = max(0.0, min(100.0, 100.0 - sat_penalty - chroma_penalty - particle_penalty - cloudiness_penalty))

    return {
        "rgb": {
            "r_mean": round(r_mean, 1),
            "g_mean": round(g_mean, 1),
            "b_mean": round(b_mean, 1),
            "r_std": round(r_std, 1),
            "g_std": round(g_std, 1),
            "b_std": round(b_std, 1),
            "r_ratio_pct": round(r_mean / rgb_sum * 100.0, 1),
            "g_ratio_pct": round(g_mean / rgb_sum * 100.0, 1),
            "b_ratio_pct": round(b_mean / rgb_sum * 100.0, 1),
            "dominant_hex": dom_hex,
        },
        "hsv": {
            "h_mean": round(float(np.mean(H)), 1),
            "s_mean": round(float(np.mean(S)), 1),
            "v_mean": round(float(np.mean(V)), 1),
            "green_pct": round(green_pct, 2),
            "brown_pct": round(brown_pct, 2),
            "yellow_pct": round(yellow_pct, 2),
            "dark_pct": round(dark_pct, 2),
            "blue_pct": round(blue_pct, 2),
            "glare_foam_pct": round(glare_foam_pct, 2),
        },
        "lab": {
            "l_star_mean": round(l_star_mean, 1),
            "a_star_mean": round(a_star_mean, 2),
            "b_star_mean": round(b_star_mean, 2),
            "chroma_mean": round(chroma_mean, 2),
        },
        "brightness_contrast": {
            "luminance_mean": round(lum_mean, 1),
            "rms_contrast": round(rms_contrast, 2),
            "michelson_contrast": round(michelson_contrast, 3),
            "dynamic_range_p95_p5": round(dynamic_range, 1),
        },
        "texture": {
            "laplacian_var": round(lap_var, 1),
            "sobel_gradient_mean": round(sobel_mean, 2),
            "edge_density_pct": round(edge_density_pct, 2),
            "entropy_bits": round(entropy_bits, 2),
        },
        "particles": {
            "visible_speck_count": particle_count,
            "specks_per_100k_px": round(particles_per_100k_px, 1),
            "particle_area_pct": round(particle_area_pct, 3),
            "note": "Morphological dark/bright speck proxy only; NOT measured TSS or NTU.",
        },
        "clarity": {
            "relative_clarity_index_0_100": round(relative_clarity_idx, 1),
            "is_measured_ntu": False,
            "note": "Relative optical appearance index (0-100); NOT measured turbidity (NTU).",
        },
        "surface": {
            "hue_std_midtone": round(hue_std_mid, 1),
            "glare_foam_pct": round(glare_foam_pct, 2),
            "uniformity_score": round(uniformity_score, 1),
            "sheen_like_pattern": sheen_like,
        },
        "roi_note": "Extracted from the center 70% region of interest to emphasize the sample container.",
    }


# ---------------------------------------------------------------------------
# Extensible Visual Classifier Architecture
# ---------------------------------------------------------------------------

class WaterVisualClassifier(ABC):
    """Interface allowing a future trained PyTorch/ONNX model to be plugged in seamlessly."""
    name: str
    version: str
    is_trained_ml_model: bool
    model_status: str  # "rule_based_prototype" | "trained_ml_validated"

    @abstractmethod
    def classify(self, features: dict[str, Any], source_type: str) -> dict[str, Any]:
        raise NotImplementedError


class RuleBasedPrototypeClassifier(WaterVisualClassifier):
    """
    Transparent, untrained rule-based visual screening classifier.
    Explicitly returns confidence_score=None and is_trained_ml_model=False so
    users never mistake heuristic thresholds for a trained deep-learning model.
    """
    name = "JALSETU Rule-Based RGB Visual Screener"
    version = "0.1-prototype"
    is_trained_ml_model = False
    model_status = "rule_based_prototype"

    def classify(self, features: dict[str, Any], source_type: str) -> dict[str, Any]:
        hsv = features["hsv"]
        lab = features["lab"]
        bc = features["brightness_contrast"]
        particles = features["particles"]
        clarity = features["clarity"]["relative_clarity_index_0_100"]
        surface = features["surface"]

        scores: dict[str, float] = {cls: 0.0 for cls in WATER_VISUAL_CLASSES}
        observations_en: list[str] = []
        observations_ta: list[str] = []
        concerns_en: list[str] = []
        concerns_ta: list[str] = []

        # Algae-like visual appearance
        if hsv["green_pct"] >= 15.0 or lab["a_star_mean"] <= -9.0:
            scores["algae_like_appearance"] = min(100.0, hsv["green_pct"] * 1.9 + max(0.0, -lab["a_star_mean"]) * 3.0)
            observations_en.append(
                f"Elevated greenish hue coverage ({hsv['green_pct']:.1f}%) and LAB a* shift ({lab['a_star_mean']:.1f})."
            )
            observations_ta.append(
                f"அதிகரித்த பச்சை நிறப் பரப்பு ({hsv['green_pct']:.1f}%) மற்றும் LAB a* மாற்றம் ({lab['a_star_mean']:.1f})."
            )
            concerns_en.append("Possible algal bloom, surface biofilm, or green vegetation tint.")
            concerns_ta.append("பாசிப் படலம் அல்லது பச்சை நிற மாசுபாடு சாத்தியம் (ஆய்வகச் சோதனை அவசியம்).")

        # Discoloured water (brown/yellow/dark tint — exclude clearly green-dominant algae hue)
        green_dominant = hsv["green_pct"] >= 25.0 and lab["a_star_mean"] <= -10.0
        if not green_dominant and (
            hsv["brown_pct"] >= 16.0 or hsv["yellow_pct"] >= 20.0 or lab["b_star_mean"] >= 14.0 or hsv["dark_pct"] >= 35.0
        ):
            scores["discoloured_water"] = min(
                100.0,
                hsv["brown_pct"] * 1.6 + hsv["yellow_pct"] * 1.2 + max(0.0, lab["b_star_mean"]) * 2.2 + max(0.0, hsv["dark_pct"] - 20.0) * 1.1,
            )
            observations_en.append(
                f"Notable colour shift detected (brown: {hsv['brown_pct']:.1f}%, yellow: {hsv['yellow_pct']:.1f}%, LAB b*: {lab['b_star_mean']:.1f})."
            )
            observations_ta.append(
                f"குறிப்பிடத்தக்க நிற மாற்றம் காணப்பட்டது (பழுப்பு: {hsv['brown_pct']:.1f}%, மஞ்சள்: {hsv['yellow_pct']:.1f}%, LAB b*: {lab['b_star_mean']:.1f})."
            )
            concerns_en.append("Visible discolouration may reflect suspended silt, iron/rust tint, organic tannins, or waste discharge.")
            concerns_ta.append("மண் வண்டல், இரும்புச் சத்து, கரிமப் பொருள் அல்லது கழிவு கலப்பால் நிற மாற்றம் ஏற்பட்டிருக்கலாம்.")

        # Visible suspended particles
        if particles["specks_per_100k_px"] >= 28.0:
            scores["visible_suspended_particles"] = min(100.0, particles["specks_per_100k_px"] * 1.15)
            observations_en.append(
                f"Morphological screening detected {particles['visible_speck_count']} small dark/bright speck(s) ({particles['specks_per_100k_px']:.1f} per 100k px)."
            )
            observations_ta.append(
                f"வடிவவியல் திரையிடலில் {particles['visible_speck_count']} சிறிய புள்ளிகள்/துகள்கள் கண்டறியப்பட்டன ({particles['specks_per_100k_px']:.1f} / 100k px)."
            )
            concerns_en.append("Visible particulates or container bubbles/scratches detected; verify against a clean reference bottle.")
            concerns_ta.append("கண்ணுக்குத் தெரியும் துகள்கள் அல்லது பாட்டில் குமிழ்கள்/கீறல்கள் இருக்கலாம்; தூய கொள்கலனில் சரிபார்க்கவும்.")

        # Cloudy-looking water (moderate saturation/haze or low contrast)
        if clarity < 70.0 and scores["algae_like_appearance"] < 40.0 and scores["discoloured_water"] < 40.0:
            scores["cloudy_looking_water"] = min(100.0, (75.0 - clarity) * 1.6 + (22.0 - min(22.0, bc["rms_contrast"])) * 1.2)
            observations_en.append(
                f"Reduced relative optical clarity index ({clarity:.1f}/100) with subdued contrast (RMS: {bc['rms_contrast']:.1f})."
            )
            observations_ta.append(
                f"குறைந்த ஒப்பீட்டுத் தெளிவு குறியீடு ({clarity:.1f}/100) மற்றும் குறைந்த மாறுபாடு (RMS: {bc['rms_contrast']:.1f})."
            )
            concerns_en.append("Hazy or cloudy appearance (NOT measured NTU) can occur from fine silt, aeration bubbles, or lighting haze.")
            concerns_ta.append("மங்கலான தோற்றம் (அளவிடப்பட்ட NTU அல்ல); நுண்ணிய வண்டல், காற்றுக் குமிழ்கள் அல்லது ஒளியால் ஏற்பட்டிருக்கலாம்.")

        if surface["sheen_like_pattern"]:
            concerns_en.append("Dark patches with mixed hue variance suggest possible surface oil-like sheen or strong reflection.")
            concerns_ta.append("அடர் திட்டுகள் மற்றும் நிற மாறுபாடு எண்ணெய் படலம் அல்லது வலுவான ஒளிப் பிரதிபலிப்பைக் குறிக்கலாம்.")

        # Clear-looking baseline score when no anomaly score dominates
        max_anom = max(
            scores["algae_like_appearance"],
            scores["discoloured_water"],
            scores["visible_suspended_particles"],
            scores["cloudy_looking_water"],
        )
        if max_anom < 25.0:
            scores["clear_looking_water"] = max(40.0, clarity)
            observations_en.append(
                f"No strong colour, algae, or speck anomaly crossed prototype thresholds (relative clarity index: {clarity:.1f}/100)."
            )
            observations_ta.append(
                f"நிறம், பாசி அல்லது துகள் வரம்புகளைத் தாண்டிய வலுவான அறிகுறி இல்லை (ஒப்பீட்டுத் தெளிவு: {clarity:.1f}/100)."
            )

        predicted_class = max(scores, key=lambda k: scores[k])

        if not concerns_en:
            concerns_en.append("Visual clarity NEVER establishes drinking-water safety. Dissolved salts, microbes, and heavy metals are invisible in RGB photos.")
            concerns_ta.append("காட்சித் தெளிவு ஒருபோதும் குடிநீர் பாதுகாப்பை உறுதிப்படுத்தாது. கரைந்த உப்புகள், நுண்ணுயிரிகள் மற்றும் கன உலோகங்கள் புகைப்படத்தில் தெரியாது.")

        # Tailored follow-up lab testing recommendations
        follow_up_en = [
            "Turbidity meter reading (measured NTU) using a calibrated nephelometer.",
            "Basic physical-chemical panel: pH, TDS, Electrical Conductivity (EC), and Dissolved Oxygen (DO).",
            "Microbial testing (Total Coliform & E. coli in 100 mL) per BIS IS 10500 before drinking use.",
        ]
        follow_up_ta = [
            "அளவுத்திருத்தப்பட்ட கருவி மூலம் துல்லியமான கலங்கல் அளவு (NTU) பரிசோதனை.",
            "அடிப்படை வேதியியல் பரிசோதனை: pH, TDS, மின் கடத்துதிறன் (EC), கரைந்த ஆக்சிஜன் (DO).",
            "குடிநீர் பயன்பாட்டிற்கு முன் BIS IS 10500 படி நுண்ணுயிரி பரிசோதனை (கோலிஃபார்ம் / E. coli).",
        ]
        if source_type == "groundwater":
            follow_up_en.append("Groundwater-specific lab check: fluoride, nitrate, iron, hardness, and arsenic/heavy metals where regionally indicated.")
            follow_up_ta.append("நிலத்தடி நீர் சிறப்புப் பரிசோதனை: ஃபுளோரைடு, நைட்ரேட், இரும்பு, கடினத்தன்மை மற்றும் கன உலோகங்கள்.")
        else:
            follow_up_en.append("Surface-water-specific lab check: BOD/COD, chlorophyll-a (if algae-like), and oil & grease (if sheen visible).")
            follow_up_ta.append("மேற்பரப்பு நீர் சிறப்புப் பரிசோதனை: BOD/COD, பச்சையம் (பாசி சந்தேகம் இருந்தால்), எண்ணெய் மற்றும் கிரீஸ்.")

        return {
            "predicted_class": predicted_class,
            "confidence_score": None,  # Honest: untrained rule-based prototype emits NO ML probability
            "is_trained_ml_model": self.is_trained_ml_model,
            "model_status": self.model_status,
            "classifier_name": self.name,
            "classifier_version": self.version,
            "heuristic_scores_note": "Relative rule-based indicator scores (0-100), NOT calibrated ML probabilities.",
            "class_scores_heuristic": {k: round(v, 1) for k, v in scores.items()},
            "observations_en": observations_en,
            "observations_ta": observations_ta,
            "potential_concerns_en": concerns_en,
            "potential_concerns_ta": concerns_ta,
            "recommended_tests_en": follow_up_en,
            "recommended_tests_ta": follow_up_ta,
        }


# Active classifier registry (swap in a trained ML classifier here once dataset + eval exist)
ACTIVE_CLASSIFIER: WaterVisualClassifier = RuleBasedPrototypeClassifier()


def run_water_vision_pipeline(
    image_path: Path,
    content_type: str,
    source_type: str = "surface_water",
) -> dict[str, Any]:
    """
    Full pipeline:
      1. Decode image with OpenCV
      2. Image quality validation (blur / exposure / resolution)
      3. Feature extraction (RGB, HSV, LAB, contrast, texture, particles, clarity, surface)
      4. Extensible visual classification (rule-based prototype unless ML model registered)
      5. Optional Gemini multimodal hook (reports unavailable if unconfigured)
    """
    img = cv2.imread(str(image_path))
    if img is None:
        return {
            "status": "invalid_image",
            "quality": {
                "status": "rejected",
                "is_usable": False,
                "metrics": {},
                "issues": [{
                    "code": "decode_failed",
                    "severity": "reject",
                    "message_en": "Uploaded file could not be decoded as a valid image.",
                    "message_ta": "பதிவேற்றப்பட்ட கோப்பைச் செல்லுபடியாகும் படமாகப் படிக்க இயலவில்லை.",
                    "guidance_en": "Upload a valid JPG, PNG, or WebP photograph.",
                    "guidance_ta": "செல்லுபடியாகும் JPG, PNG அல்லது WebP படத்தைப் பதிவேற்றவும்.",
                }],
            },
            "limitations_en": SAFETY_LIMITATION_EN,
            "limitations_ta": SAFETY_LIMITATION_TA,
        }

    quality = validate_image_quality(img)
    if not quality["is_usable"]:
        return {
            "status": "quality_rejected",
            "quality": quality,
            "features": None,
            "classification": None,
            "optional_ai": None,
            "limitations_en": SAFETY_LIMITATION_EN,
            "limitations_ta": SAFETY_LIMITATION_TA,
        }

    features = extract_visual_features(img)
    classification = ACTIVE_CLASSIFIER.classify(features, source_type)
    gemini = analyze_image_gemini_optional(image_path, content_type)

    return {
        "status": "analyzed",
        "opencv_version": cv2.__version__,
        "quality": quality,
        "features": features,
        "classification": classification,
        "optional_ai": {
            "provider": gemini["provider"],
            "model_name": gemini["model_name"],
            "execution_status": gemini["execution_status"],
            "summary_en": gemini["preliminary_summary_en"],
            "summary_ta": gemini["preliminary_summary_ta"],
            "error_message": gemini["error_message"],
        },
        "limitations_en": (
            SAFETY_LIMITATION_EN
            + " RGB camera analysis CANNOT measure pH, TDS, dissolved oxygen, heavy metals, microbial contamination, or true nephelometric turbidity (NTU)."
        ),
        "limitations_ta": (
            SAFETY_LIMITATION_TA
            + " RGB கேமரா பகுப்பாய்வு pH, TDS, கரைந்த ஆக்சிஜன் (DO), கன உலோகங்கள், நுண்ணுயிரி மாசுபாடு அல்லது உண்மையான கலங்கல் அளவை (NTU) அளவிட முடியாது."
        ),
    }

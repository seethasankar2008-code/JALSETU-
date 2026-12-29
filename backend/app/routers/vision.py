from __future__ import annotations

import secrets
import time
from pathlib import Path
from typing import Optional

import cv2
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from ..config import settings
from ..database import get_db
from ..models import AuditLog, Region, User, VisionScan
from ..security import check_rate_limit, get_optional_user
from ..services.vision_pipeline import (
    ACTIVE_CLASSIFIER,
    WATER_VISUAL_CLASSES,
    run_water_vision_pipeline,
)

router = APIRouter(prefix="/api/vision", tags=["Camera Water Vision Intelligence"])


def _generate_scan_code() -> str:
    year = time.gmtime().tm_year
    num = secrets.randbelow(900000) + 100000
    return f"VIS-{year}-{num}"


def _detect_image_magic(raw: bytes) -> bool:
    """Basic magic-byte verification to ensure uploaded payload is an actual image."""
    if raw.startswith(b"\xff\xd8\xff"):
        return True  # JPEG
    if raw.startswith(b"\x89PNG\r\n\x1a\n"):
        return True  # PNG
    if len(raw) >= 12 and raw[:4] == b"RIFF" and raw[8:12] == b"WEBP":
        return True  # WebP
    return False


def _serialize_scan(scan: VisionScan, include_details: bool = True) -> dict:
    data = {
        "id": scan.id,
        "scan_code": scan.scan_code,
        "region_id": scan.region_id,
        "region_name_en": scan.region.name_en if scan.region else None,
        "region_name_ta": scan.region.name_ta if scan.region else None,
        "source_type": scan.source_type,
        "capture_mode": scan.capture_mode,
        "sample_label": scan.sample_label,
        "container_notes": scan.container_notes,
        "image_url": scan.image_url,
        "original_filename": scan.original_filename,
        "file_size_bytes": scan.file_size_bytes,
        "quality_status": scan.quality_status,
        "predicted_class": scan.predicted_class,
        "classifier_name": scan.classifier_name,
        "classifier_version": scan.classifier_version,
        "model_status": scan.model_status,
        "is_trained_ml_model": scan.is_trained_ml_model,
        "confidence_score": scan.confidence_score,
        "opencv_version": scan.opencv_version,
        "provenance_status": scan.provenance_status,
        "created_at": scan.created_at.isoformat(),
    }
    if include_details:
        data["quality"] = scan.quality_json
        data["features"] = scan.features_json
        data["classification"] = scan.classification_json
        data["optional_ai"] = scan.optional_ai_json
        data["limitations_en"] = scan.limitations_en
        data["limitations_ta"] = scan.limitations_ta
    else:
        data["relative_clarity_index"] = (
            scan.features_json.get("clarity", {}).get("relative_clarity_index_0_100")
            if scan.features_json
            else None
        )
    return data


@router.get("/status")
def vision_status():
    return {
        "opencv_version": cv2.__version__,
        "active_classifier": {
            "name": ACTIVE_CLASSIFIER.name,
            "version": ACTIVE_CLASSIFIER.version,
            "is_trained_ml_model": ACTIVE_CLASSIFIER.is_trained_ml_model,
            "model_status": ACTIVE_CLASSIFIER.model_status,
            "classes": list(WATER_VISUAL_CLASSES),
        },
        "gemini_vision_configured": bool(settings.GEMINI_API_KEY),
        "max_upload_bytes": settings.MAX_UPLOAD_BYTES,
        "allowed_formats": sorted(settings.ALLOWED_IMAGE_EXTS),
    }


@router.post("/analyze")
async def analyze_water_sample(
    request: Request,
    image: UploadFile = File(...),
    source_type: str = Form("surface_water"),
    capture_mode: str = Form("upload"),
    region_id: Optional[int] = Form(None),
    sample_label: str = Form(""),
    container_notes: str = Form(""),
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
):
    check_rate_limit(request, "vision_analyze", limit=30, window_seconds=60)

    if source_type not in {"surface_water", "groundwater"}:
        raise HTTPException(status_code=400, detail="source_type must be 'surface_water' or 'groundwater'.")
    if capture_mode not in {"camera", "upload"}:
        capture_mode = "upload"

    if region_id is not None and not db.get(Region, region_id):
        raise HTTPException(status_code=404, detail="Selected region not found.")

    filename = image.filename or "capture.jpg"
    ext = Path(filename).suffix.lower()
    if ext not in settings.ALLOWED_IMAGE_EXTS:
        # Handle camera blob captures that might arrive without an extension
        ct_map = {"image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp"}
        if image.content_type in ct_map:
            ext = ct_map[image.content_type]
        else:
            raise HTTPException(status_code=400, detail="Unsupported image format. Upload JPG, PNG, or WebP.")

    raw_bytes = await image.read()
    if len(raw_bytes) == 0:
        raise HTTPException(status_code=400, detail="Uploaded image file is empty.")
    if len(raw_bytes) > settings.MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=413,
            detail=f"Image exceeds maximum allowed size ({settings.MAX_UPLOAD_BYTES // (1024 * 1024)} MB).",
        )
    if not _detect_image_magic(raw_bytes):
        raise HTTPException(status_code=400, detail="File contents do not match a valid JPG, PNG, or WebP image.")

    safe_name = f"vis_{int(time.time())}_{secrets.token_hex(6)}{ext}"
    dest = settings.UPLOAD_DIR / "vision" / safe_name
    dest.write_bytes(raw_bytes)

    result = run_water_vision_pipeline(dest, image.content_type or "image/jpeg", source_type)

    if result["status"] in {"invalid_image", "quality_rejected"}:
        # Remove unusable image from disk so rejected captures do not bloat storage
        try:
            dest.unlink(missing_ok=True)
        except OSError:
            pass
        return JSONResponse(
            status_code=422,
            content={
                "status": result["status"],
                "detail": "Image did not pass quality validation. Please recapture using the guidance below.",
                "quality": result["quality"],
                "limitations_en": result["limitations_en"],
                "limitations_ta": result["limitations_ta"],
            },
        )

    scan_code = _generate_scan_code()
    while db.query(VisionScan).filter(VisionScan.scan_code == scan_code).first():
        scan_code = _generate_scan_code()

    cls = result["classification"]
    scan = VisionScan(
        scan_code=scan_code,
        region_id=region_id,
        user_id=current_user.id if current_user else None,
        source_type=source_type,
        capture_mode=capture_mode,
        sample_label=sample_label.strip()[:180],
        container_notes=container_notes.strip()[:240],
        stored_filename=safe_name,
        original_filename=Path(filename).name[:200],
        content_type=image.content_type or "image/jpeg",
        file_size_bytes=len(raw_bytes),
        image_url=f"/uploads/vision/{safe_name}",
        quality_status=result["quality"]["status"],
        quality_json=result["quality"],
        features_json=result["features"],
        predicted_class=cls["predicted_class"],
        classifier_name=cls["classifier_name"],
        classifier_version=cls["classifier_version"],
        model_status=cls["model_status"],
        is_trained_ml_model=cls["is_trained_ml_model"],
        confidence_score=cls["confidence_score"],
        classification_json=cls,
        optional_ai_json=result["optional_ai"],
        limitations_en=result["limitations_en"],
        limitations_ta=result["limitations_ta"],
        opencv_version=result["opencv_version"],
        provenance_status="estimated",
    )
    db.add(scan)
    db.flush()
    db.add(AuditLog(
        actor_user_id=current_user.id if current_user else None,
        actor_email=current_user.email if current_user else "anonymous",
        action="vision_scan_analyzed",
        entity_type="vision_scan",
        entity_id=str(scan.id),
        details_json={
            "scan_code": scan_code,
            "source_type": source_type,
            "quality_status": scan.quality_status,
            "predicted_class": scan.predicted_class,
        },
        ip_address=request.client.host if request.client else "",
    ))
    db.commit()
    db.refresh(scan)

    return _serialize_scan(scan, include_details=True)


@router.get("/history")
def list_vision_history(
    source_type: Optional[str] = Query(default=None),
    limit: int = Query(default=30, ge=1, le=100),
    db: Session = Depends(get_db),
):
    q = db.query(VisionScan)
    if source_type in {"surface_water", "groundwater"}:
        q = q.filter(VisionScan.source_type == source_type)
    rows = q.order_by(VisionScan.created_at.desc()).limit(limit).all()
    return {
        "total": len(rows),
        "items": [_serialize_scan(r, include_details=False) for r in rows],
    }


@router.get("/report/{scan_id}")
def get_vision_report(scan_id: int, db: Session = Depends(get_db)):
    scan = db.get(VisionScan, scan_id)
    if not scan:
        raise HTTPException(status_code=404, detail="Vision screening report not found.")
    return _serialize_scan(scan, include_details=True)

from __future__ import annotations

import math
import secrets
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile, status
from sqlalchemy.orm import Session

from ..config import settings
from ..database import get_db
from ..models import (
    AIAssessment,
    AnonymousTrackingCredential,
    AuditLog,
    Notification,
    Region,
    Report,
    ReportImage,
    ReportStatusHistory,
    User,
)
from ..schemas import TranslateRequest
from ..security import (
    check_rate_limit,
    generate_tracking_code,
    generate_tracking_token,
    get_current_user,
    get_optional_user,
    hash_token,
)
from ..services.intelligence import compute_report_priority
from ..services.translation import translate_text
from ..services.vision import analyze_image_gemini_optional, analyze_image_opencv

router = APIRouter(prefix="/api/reports", tags=["Citizen Reporting"])


def _haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    dlat = math.radians(lat2 - lat1)
    dlng = math.radians(lng2 - lng1)
    a = math.sin(dlat / 2) ** 2 + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlng / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def serialize_report(rpt: Report, include_private: bool = False) -> dict:
    active_assignment = next((a for a in rpt.assignments if a.is_active), None)
    data = {
        "id": rpt.id,
        "tracking_code": rpt.tracking_code,
        "region_id": rpt.region_id,
        "region_name_en": rpt.region.name_en if rpt.region else None,
        "region_name_ta": rpt.region.name_ta if rpt.region else None,
        "is_anonymous": rpt.is_anonymous,
        "category": rpt.category,
        "original_language": rpt.original_language,
        "original_description": rpt.original_description,
        "translated_description": rpt.translated_description,
        "translated_language": rpt.translated_language,
        "translation_provider": rpt.translation_provider,
        "translation_model": rpt.translation_model,
        "translation_status": rpt.translation_status,
        "translated_at": rpt.translated_at.isoformat() if rpt.translated_at else None,
        "lat": round(rpt.lat, 2) if (not include_private and rpt.is_sensitive_location) else rpt.lat,
        "lng": round(rpt.lng, 2) if (not include_private and rpt.is_sensitive_location) else rpt.lng,
        "location_label": rpt.location_label,
        "is_sensitive_location": rpt.is_sensitive_location,
        "input_mode": rpt.input_mode,
        "voice_language": rpt.voice_language,
        "observed_at": rpt.observed_at.isoformat(),
        "status": rpt.status,
        "priority_level": rpt.priority_level,
        "priority_score": rpt.priority_score,
        "priority_rationale_json": rpt.priority_rationale_json or [],
        "verification_notes": rpt.verification_notes,
        "field_inspection_notes": rpt.field_inspection_notes,
        "action_taken_notes": rpt.action_taken_notes,
        "rejection_reason": rpt.rejection_reason,
        "possible_duplicate_of_id": rpt.possible_duplicate_of_id,
        "moderation_flag": rpt.moderation_flag,
        "provenance_status": rpt.provenance_status,
        "created_at": rpt.created_at.isoformat(),
        "updated_at": rpt.updated_at.isoformat(),
        "resolved_at": rpt.resolved_at.isoformat() if rpt.resolved_at else None,
        "images": [
            {
                "id": img.id,
                "url": img.public_url,
                "original_filename": img.original_filename,
                "file_size_bytes": img.file_size_bytes,
                "uploaded_at": img.uploaded_at.isoformat(),
            }
            for img in rpt.images
        ],
        "ai_assessments": [
            {
                "id": a.id,
                "engine_type": a.engine_type,
                "provider": a.provider,
                "model_name": a.model_name,
                "model_version": a.model_version,
                "execution_status": a.execution_status,
                "possible_category": a.possible_category,
                "confidence_score": a.confidence_score,
                "indicators": a.indicators_json or [],
                "metrics": a.metrics_json or {},
                "preliminary_summary_en": a.preliminary_summary_en,
                "preliminary_summary_ta": a.preliminary_summary_ta,
                "limitations_en": a.limitations_en,
                "limitations_ta": a.limitations_ta,
                "recommended_steps": a.recommended_steps_json or [],
                "error_message": a.error_message,
                "created_at": a.created_at.isoformat(),
            }
            for a in rpt.ai_assessments
        ],
        "history": [
            {
                "id": h.id,
                "previous_status": h.previous_status,
                "new_status": h.new_status,
                "note": h.note,
                "actor_role": h.actor_role,
                "created_at": h.created_at.isoformat(),
            }
            for h in rpt.history
        ],
        "assignment": {
            "department_id": active_assignment.department_id,
            "department_name_en": active_assignment.department.name_en,
            "department_name_ta": active_assignment.department.name_ta,
            "officer_user_id": active_assignment.officer_user_id,
            "officer_name": active_assignment.officer.full_name if active_assignment.officer else None,
            "note": active_assignment.note,
            "assigned_at": active_assignment.assigned_at.isoformat(),
        } if active_assignment else None,
    }
    if include_private:
        data["contact_name"] = rpt.contact_name
        data["contact_phone_or_email"] = rpt.contact_phone_or_email
        data["reporter_user_id"] = rpt.reporter_user_id
    return data


@router.post("/submit", status_code=status.HTTP_201_CREATED)
async def submit_report(
    request: Request,
    region_id: int = Form(...),
    category: str = Form(...),
    description: str = Form(...),
    original_language: str = Form("en"),
    lat: float = Form(...),
    lng: float = Form(...),
    location_label: str = Form(""),
    input_mode: str = Form("text"),
    voice_language: Optional[str] = Form(None),
    is_anonymous: bool = Form(True),
    is_sensitive_location: bool = Form(False),
    contact_name: Optional[str] = Form(None),
    contact_phone_or_email: Optional[str] = Form(None),
    photo: Optional[UploadFile] = File(None),
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
):
    check_rate_limit(request, "report_submit", limit=20, window_seconds=60)

    valid_categories = {
        "pollution", "drinking_supply", "scarcity", "leakage",
        "groundwater", "damaged_infra", "sewage", "other",
    }
    if category not in valid_categories:
        raise HTTPException(status_code=400, detail=f"Invalid category. Expected one of: {sorted(valid_categories)}")

    desc = description.strip()
    if len(desc) < 10:
        raise HTTPException(status_code=400, detail="Please provide at least 10 characters describing the issue.")
    if not (-90 <= lat <= 90 and -180 <= lng <= 180):
        raise HTTPException(status_code=400, detail="Invalid coordinates.")
    if original_language not in {"en", "ta"}:
        original_language = "en"

    region = db.get(Region, region_id)
    if not region:
        raise HTTPException(status_code=404, detail="Selected region not found.")

    # Duplicate detection within ~1 km & same category & open status
    nearby_same_cat = 0
    possible_dup_id = None
    existing_open = db.query(Report).filter(
        Report.region_id == region_id,
        Report.status.notin_(["resolved", "rejected"]),
    ).all()
    for ex in existing_open:
        dist = _haversine_km(lat, lng, ex.lat, ex.lng)
        if dist <= 2.0:
            nearby_same_cat += 1
        if dist <= 0.35 and ex.category == category and possible_dup_id is None:
            possible_dup_id = ex.id

    tracking_code = generate_tracking_code()
    while db.query(Report).filter(Report.tracking_code == tracking_code).first():
        tracking_code = generate_tracking_code()
    raw_tracking_token = generate_tracking_token()

    rpt = Report(
        tracking_code=tracking_code,
        region_id=region_id,
        reporter_user_id=(None if is_anonymous or not current_user else current_user.id),
        is_anonymous=True if (is_anonymous or not current_user) else False,
        category=category,
        original_language=original_language,
        original_description=desc,
        translation_status="not_requested",
        lat=lat,
        lng=lng,
        location_label=location_label.strip()[:240],
        is_sensitive_location=is_sensitive_location,
        contact_name=(contact_name.strip()[:120] if contact_name else None),
        contact_phone_or_email=(contact_phone_or_email.strip()[:160] if contact_phone_or_email else None),
        input_mode=input_mode if input_mode in {"text", "voice", "mixed"} else "text",
        voice_language=voice_language,
        status="submitted",
        possible_duplicate_of_id=possible_dup_id,
        moderation_flag="duplicate_suspect" if possible_dup_id else "clean",
        provenance_status="citizen_reported",
    )
    db.add(rpt)
    db.flush()

    db.add(AnonymousTrackingCredential(
        report_id=rpt.id,
        token_hash=hash_token(raw_tracking_token),
    ))

    cv_indicator_count = 0
    has_photo = False

    # Secure photo upload + real OpenCV screening + optional Gemini Vision
    if photo and photo.filename:
        ext = Path(photo.filename).suffix.lower()
        if ext not in settings.ALLOWED_IMAGE_EXTS:
            raise HTTPException(status_code=400, detail="Unsupported image format. Use JPG, PNG, or WebP.")
        raw_bytes = await photo.read()
        if len(raw_bytes) > settings.MAX_UPLOAD_BYTES:
            raise HTTPException(status_code=400, detail="Uploaded image exceeds the maximum allowed size (8 MB).")
        if len(raw_bytes) == 0:
            raise HTTPException(status_code=400, detail="Uploaded image file is empty.")

        safe_name = f"rpt_{rpt.id}_{secrets.token_hex(8)}{ext}"
        dest = settings.UPLOAD_DIR / "reports" / safe_name
        dest.write_bytes(raw_bytes)
        has_photo = True

        img_row = ReportImage(
            report_id=rpt.id,
            stored_filename=safe_name,
            original_filename=Path(photo.filename).name[:200],
            content_type=photo.content_type or "image/jpeg",
            file_size_bytes=len(raw_bytes),
            public_url=f"/uploads/reports/{safe_name}",
        )
        db.add(img_row)
        db.flush()

        # Execute real OpenCV pixel-feature screening
        cv_out = analyze_image_opencv(dest)
        cv_indicator_count = len(cv_out["indicators"])
        db.add(AIAssessment(
            report_id=rpt.id,
            image_id=img_row.id,
            engine_type=cv_out["engine_type"],
            provider=cv_out["provider"],
            model_name=cv_out["model_name"],
            model_version=cv_out["model_version"],
            execution_status=cv_out["execution_status"],
            possible_category=cv_out["possible_category"],
            confidence_score=cv_out["confidence_score"],
            indicators_json=cv_out["indicators"],
            metrics_json=cv_out["metrics"],
            preliminary_summary_en=cv_out["preliminary_summary_en"],
            preliminary_summary_ta=cv_out["preliminary_summary_ta"],
            limitations_en=cv_out["limitations_en"],
            limitations_ta=cv_out["limitations_ta"],
            recommended_steps_json=cv_out["recommended_steps"],
            error_message=cv_out["error_message"],
        ))

        # Optional Gemini Vision (records explicit 'unavailable' if GEMINI_API_KEY not set)
        gem_out = analyze_image_gemini_optional(dest, photo.content_type or "image/jpeg")
        db.add(AIAssessment(
            report_id=rpt.id,
            image_id=img_row.id,
            engine_type=gem_out["engine_type"],
            provider=gem_out["provider"],
            model_name=gem_out["model_name"],
            model_version=gem_out["model_version"],
            execution_status=gem_out["execution_status"],
            possible_category=gem_out["possible_category"],
            confidence_score=gem_out["confidence_score"],
            indicators_json=gem_out["indicators"],
            metrics_json=gem_out["metrics"],
            preliminary_summary_en=gem_out["preliminary_summary_en"],
            preliminary_summary_ta=gem_out["preliminary_summary_ta"],
            limitations_en=gem_out["limitations_en"],
            limitations_ta=gem_out["limitations_ta"],
            recommended_steps_json=gem_out["recommended_steps"],
            error_message=gem_out["error_message"],
        ))

    # Compute transparent rule-based priority score
    p_score, p_level, rationale = compute_report_priority(
        category=category,
        nearby_report_count=nearby_same_cat,
        age_hours=0.0,
        has_photo=has_photo,
        cv_indicator_count=cv_indicator_count,
        region_scarcity_risk="high" if region.is_pilot else "moderate",
        has_lab_exceedance=False,
    )
    rpt.priority_score = p_score
    rpt.priority_level = p_level
    rpt.priority_rationale_json = rationale

    db.add(AIAssessment(
        report_id=rpt.id,
        engine_type="rule_based_priority",
        provider="JALSETU Deterministic Triage Engine",
        model_name="Rule-Based Risk Scorer",
        model_version="1.0",
        execution_status="executed",
        possible_category=category,
        confidence_score=None,
        indicators_json=[{"code": f["factor"], "label_en": f["reason_en"], "points": f["points"]} for f in rationale],
        metrics_json={"priority_score": p_score, "priority_level": p_level, "nearby_reports_2km": nearby_same_cat},
        preliminary_summary_en=f"Rule-based priority score {p_score}/100 ({p_level}). Requires human review before action.",
        preliminary_summary_ta=f"விதி-அடிப்படையிலான முன்னுரிமை மதிப்பெண் {p_score}/100 ({p_level}). நடவடிக்கைக்கு முன் மனித ஆய்வு அவசியம்.",
        limitations_en="Deterministic rule-based triage only; not machine learning. Human officers make all final decisions.",
        limitations_ta="விதி-அடிப்படையிலான மதிப்பீடு மட்டுமே; இயந்திரக் கற்றல் அல்ல. இறுதி முடிவுகளை அதிகாரிகளே எடுப்பார்கள்.",
        recommended_steps_json=["Verify report context on GIS map.", "Assign to the relevant department if validated."],
    ))

    db.add(ReportStatusHistory(
        report_id=rpt.id,
        previous_status=None,
        new_status="submitted",
        note="Report submitted via citizen portal.",
        actor_user_id=current_user.id if (current_user and not is_anonymous) else None,
        actor_role="citizen",
    ))

    # Notify active authority users
    from ..models import Role
    auth_role = db.query(Role).filter(Role.code == "authority").first()
    if auth_role:
        for au in db.query(User).filter(User.role_id == auth_role.id, User.is_active == True).all():
            db.add(Notification(
                user_id=au.id,
                title_en=f"New Report {tracking_code} ({p_level.title()})",
                title_ta=f"புதிய புகார் {tracking_code} ({p_level})",
                message_en=f"Category: {category}. Submitted in {region.name_en}.",
                message_ta=f"வகை: {category}. {region.name_ta} பகுதியில் பதிவு செய்யப்பட்டது.",
                severity="warning" if p_level in {"high", "critical"} else "info",
                related_report_id=rpt.id,
            ))

    db.add(AuditLog(
        actor_user_id=current_user.id if (current_user and not is_anonymous) else None,
        actor_email=current_user.email if (current_user and not is_anonymous) else "anonymous",
        action="report_submitted",
        entity_type="report",
        entity_id=str(rpt.id),
        details_json={"tracking_code": tracking_code, "category": category, "has_photo": has_photo, "duplicate_suspect": bool(possible_dup_id)},
        ip_address=request.client.host if request.client else "",
    ))

    db.commit()
    db.refresh(rpt)

    return {
        "tracking_code": tracking_code,
        "tracking_token": raw_tracking_token,
        "duplicate_warning": bool(possible_dup_id),
        "possible_duplicate_of_id": possible_dup_id,
        "report": serialize_report(rpt, include_private=False),
    }


@router.get("/track")
def track_report(
    request: Request,
    tracking_code: str = Query(..., min_length=4),
    tracking_token: str = Query(..., min_length=8),
    db: Session = Depends(get_db),
):
    """Anonymous secure report tracking requiring BOTH tracking code AND unguessable token."""
    check_rate_limit(request, "report_track", limit=40, window_seconds=60)
    rpt = db.query(Report).filter(Report.tracking_code == tracking_code.strip().upper()).first()
    if not rpt or not rpt.tracking_credential:
        raise HTTPException(status_code=404, detail="Report not found or invalid tracking credentials.")
    if rpt.tracking_credential.token_hash != hash_token(tracking_token.strip()):
        raise HTTPException(status_code=403, detail="Invalid tracking token.")
    rpt.tracking_credential.last_accessed_at = datetime.now(timezone.utc)
    db.commit()
    return serialize_report(rpt, include_private=False)


@router.get("/mine")
def my_reports(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.query(Report).filter(Report.reporter_user_id == user.id).order_by(Report.created_at.desc()).all()
    return [serialize_report(r, include_private=True) for r in rows]


@router.post("/{report_id}/translate")
def request_translation(
    report_id: int,
    payload: TranslateRequest,
    db: Session = Depends(get_db),
):
    """Triggers a real translation provider if configured; NEVER fabricates translations."""
    rpt = db.get(Report, report_id)
    if not rpt:
        raise HTTPException(status_code=404, detail="Report not found.")
    result = translate_text(rpt.original_description, rpt.original_language, payload.target_language)
    rpt.translation_status = result["status"]
    rpt.translation_provider = result["provider"]
    rpt.translation_model = result["model"]
    rpt.translated_language = result["target_language"]
    if result["status"] == "completed":
        rpt.translated_description = result["translated_text"]
        rpt.translated_at = result["translated_at"]
    db.commit()
    return {
        "report_id": rpt.id,
        "original_language": rpt.original_language,
        "original_description": rpt.original_description,
        "translation": {
            "status": result["status"],
            "translated_text": result["translated_text"],
            "target_language": result["target_language"],
            "provider": result["provider"],
            "model": result["model"],
            "translated_at": result["translated_at"].isoformat() if result["translated_at"] else None,
            "message": result["message"],
        },
    }

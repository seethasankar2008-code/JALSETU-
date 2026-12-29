from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import (
    Assignment,
    AuditLog,
    Department,
    GroundwaterObservation,
    Notification,
    Region,
    Report,
    ReportStatusHistory,
    User,
    WaterQualityMeasurement,
)
from ..schemas import ReportAssignRequest, ReportStatusUpdate
from ..security import get_current_user, require_roles
from .reports import serialize_report

router = APIRouter(prefix="/api/authority", tags=["Authority Portal"])


@router.get("/analytics")
def authority_analytics(
    user: User = Depends(require_roles("officer", "authority", "admin")),
    db: Session = Depends(get_db),
):
    reports = db.query(Report).all()
    total = len(reports)
    verified = sum(1 for r in reports if r.status in {"verified", "assigned", "in_progress", "resolved"})
    resolved = sum(1 for r in reports if r.status == "resolved")
    rejected = sum(1 for r in reports if r.status == "rejected")
    pending = sum(1 for r in reports if r.status in {"submitted", "under_review", "verified", "assigned", "in_progress", "reopened"})

    by_category: dict[str, int] = {}
    by_priority: dict[str, int] = {}
    by_status: dict[str, int] = {}
    by_region: dict[str, int] = {}
    resolution_hours: list[float] = []

    for r in reports:
        by_category[r.category] = by_category.get(r.category, 0) + 1
        by_priority[r.priority_level] = by_priority.get(r.priority_level, 0) + 1
        by_status[r.status] = by_status.get(r.status, 0) + 1
        reg_name = r.region.name_en if r.region else f"Region {r.region_id}"
        by_region[reg_name] = by_region.get(reg_name, 0) + 1
        if r.resolved_at and r.created_at:
            diff_h = (r.resolved_at - r.created_at).total_seconds() / 3600.0
            if diff_h >= 0:
                resolution_hours.append(diff_h)

    avg_resolution_hours = round(sum(resolution_hours) / len(resolution_hours), 1) if resolution_hours else None

    return {
        "computed_from": "database_records_only",
        "totals": {
            "total_reports": total,
            "verified_or_progressed": verified,
            "pending_reports": pending,
            "resolved_reports": resolved,
            "rejected_reports": rejected,
            "avg_resolution_hours": avg_resolution_hours,
            "groundwater_observations": db.query(func.count(GroundwaterObservation.id)).scalar() or 0,
            "water_quality_records": db.query(func.count(WaterQualityMeasurement.id)).scalar() or 0,
        },
        "by_category": [{"name": k, "count": v} for k, v in sorted(by_category.items())],
        "by_priority": [{"name": k, "count": v} for k, v in sorted(by_priority.items())],
        "by_status": [{"name": k, "count": v} for k, v in sorted(by_status.items())],
        "by_region": [{"name": k, "count": v} for k, v in sorted(by_region.items())],
    }


@router.get("/reports")
def list_reports_authority(
    region_id: int | None = Query(default=None),
    category: str | None = Query(default=None),
    priority: str | None = Query(default=None),
    status: str | None = Query(default=None),
    user: User = Depends(require_roles("officer", "authority", "admin")),
    db: Session = Depends(get_db),
):
    q = db.query(Report)
    if region_id:
        q = q.filter(Report.region_id == region_id)
    if category:
        q = q.filter(Report.category == category)
    if priority:
        q = q.filter(Report.priority_level == priority)
    if status:
        q = q.filter(Report.status == status)
    rows = q.order_by(Report.priority_score.desc(), Report.created_at.desc()).all()
    return [serialize_report(r, include_private=True) for r in rows]


@router.post("/reports/{report_id}/status")
def update_report_status(
    report_id: int,
    payload: ReportStatusUpdate,
    user: User = Depends(require_roles("officer", "authority", "admin")),
    db: Session = Depends(get_db),
):
    rpt = db.get(Report, report_id)
    if not rpt:
        raise HTTPException(status_code=404, detail="Report not found.")
    if payload.new_status == "rejected" and not (payload.rejection_reason or payload.note).strip():
        raise HTTPException(status_code=400, detail="A rejection reason is required when rejecting a report.")

    prev = rpt.status
    rpt.status = payload.new_status
    if payload.verification_notes is not None:
        rpt.verification_notes = payload.verification_notes
    if payload.field_inspection_notes is not None:
        rpt.field_inspection_notes = payload.field_inspection_notes
    if payload.action_taken_notes is not None:
        rpt.action_taken_notes = payload.action_taken_notes
    if payload.rejection_reason is not None:
        rpt.rejection_reason = payload.rejection_reason
    if payload.new_status == "resolved":
        rpt.resolved_at = datetime.now(timezone.utc)
    elif payload.new_status == "reopened":
        rpt.resolved_at = None

    db.add(ReportStatusHistory(
        report_id=rpt.id,
        previous_status=prev,
        new_status=payload.new_status,
        note=payload.note.strip() or payload.rejection_reason or "",
        actor_user_id=user.id,
        actor_role=user.role.code,
    ))
    if rpt.reporter_user_id:
        db.add(Notification(
            user_id=rpt.reporter_user_id,
            title_en=f"Report {rpt.tracking_code} Updated: {payload.new_status.replace('_', ' ').title()}",
            title_ta=f"புகார் {rpt.tracking_code} நிலை புதுப்பிக்கப்பட்டது: {payload.new_status}",
            message_en=payload.note.strip() or "An officer updated the status of your water-issue report.",
            message_ta=payload.note.strip() or "உங்கள் புகாரின் நிலையை அலுவலர் புதுப்பித்துள்ளார்.",
            severity="success" if payload.new_status == "resolved" else "info",
            related_report_id=rpt.id,
        ))
    db.add(AuditLog(
        actor_user_id=user.id,
        actor_email=user.email,
        action="report_status_updated",
        entity_type="report",
        entity_id=str(rpt.id),
        details_json={"from": prev, "to": payload.new_status},
    ))
    db.commit()
    db.refresh(rpt)
    return serialize_report(rpt, include_private=True)


@router.post("/reports/{report_id}/assign")
def assign_report(
    report_id: int,
    payload: ReportAssignRequest,
    user: User = Depends(require_roles("authority", "admin")),
    db: Session = Depends(get_db),
):
    rpt = db.get(Report, report_id)
    if not rpt:
        raise HTTPException(status_code=404, detail="Report not found.")
    dept = db.get(Department, payload.department_id)
    if not dept:
        raise HTTPException(status_code=404, detail="Department not found.")

    # Deactivate prior assignments
    for a in rpt.assignments:
        a.is_active = False

    db.add(Assignment(
        report_id=rpt.id,
        department_id=dept.id,
        officer_user_id=payload.officer_user_id,
        assigned_by_user_id=user.id,
        note=payload.note.strip(),
        is_active=True,
    ))
    prev = rpt.status
    if rpt.status in {"submitted", "under_review", "verified", "reopened"}:
        rpt.status = "assigned"
    db.add(ReportStatusHistory(
        report_id=rpt.id,
        previous_status=prev,
        new_status=rpt.status,
        note=f"Assigned to {dept.name_en}. {payload.note.strip()}".strip(),
        actor_user_id=user.id,
        actor_role=user.role.code,
    ))
    if payload.officer_user_id:
        db.add(Notification(
            user_id=payload.officer_user_id,
            title_en=f"Assigned Report {rpt.tracking_code}",
            title_ta=f"புகார் ஒதுக்கப்பட்டது: {rpt.tracking_code}",
            message_en=f"Assigned under {dept.name_en}.",
            message_ta=f"{dept.name_ta} பிரிவின் கீழ் ஒதுக்கப்பட்டுள்ளது.",
            severity="info",
            related_report_id=rpt.id,
        ))
    db.add(AuditLog(
        actor_user_id=user.id,
        actor_email=user.email,
        action="report_assigned",
        entity_type="report",
        entity_id=str(rpt.id),
        details_json={"department_id": dept.id, "officer_user_id": payload.officer_user_id},
    ))
    db.commit()
    db.refresh(rpt)
    return serialize_report(rpt, include_private=True)


@router.get("/officers")
def list_officers(
    user: User = Depends(require_roles("authority", "admin")),
    db: Session = Depends(get_db),
):
    rows = db.query(User).filter(User.is_active == True).all()
    return [
        {
            "id": u.id,
            "full_name": u.full_name,
            "email": u.email,
            "role_code": u.role.code,
            "department_id": u.department_id,
            "department_name_en": u.department.name_en if u.department else None,
        }
        for u in rows
        if u.role.code in {"officer", "authority"}
    ]


@router.get("/notifications")
def my_notifications(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = (
        db.query(Notification)
        .filter(Notification.user_id == user.id)
        .order_by(Notification.created_at.desc())
        .limit(40)
        .all()
    )
    return [
        {
            "id": n.id,
            "title_en": n.title_en,
            "title_ta": n.title_ta,
            "message_en": n.message_en,
            "message_ta": n.message_ta,
            "severity": n.severity,
            "related_report_id": n.related_report_id,
            "is_read": n.is_read,
            "created_at": n.created_at.isoformat(),
        }
        for n in rows
    ]


@router.post("/notifications/{notif_id}/read")
def mark_notification_read(notif_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    n = db.query(Notification).filter(Notification.id == notif_id, Notification.user_id == user.id).first()
    if not n:
        raise HTTPException(status_code=404, detail="Notification not found.")
    n.is_read = True
    db.commit()
    return {"ok": True}

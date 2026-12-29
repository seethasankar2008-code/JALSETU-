from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import (
    AuditLog,
    DataSource,
    Department,
    Region,
    Report,
    Role,
    SystemConfig,
    User,
)
from ..schemas import (
    AdminDataSourceUpdate,
    AdminDepartmentCreate,
    AdminRegionCreate,
    AdminUserCreate,
    ReportModerationRequest,
    SystemConfigUpdate,
)
from ..security import hash_password, require_roles

router = APIRouter(prefix="/api/admin", tags=["Administration"])


@router.get("/overview")
def admin_overview(user: User = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    return {
        "users_count": db.query(func.count(User.id)).scalar() or 0,
        "departments_count": db.query(func.count(Department.id)).scalar() or 0,
        "regions_count": db.query(func.count(Region.id)).scalar() or 0,
        "reports_count": db.query(func.count(Report.id)).scalar() or 0,
        "flagged_reports_count": db.query(func.count(Report.id)).filter(
            Report.moderation_flag.in_(["duplicate_suspect", "spam_suspect", "under_moderation"])
        ).scalar() or 0,
        "data_sources_count": db.query(func.count(DataSource.id)).scalar() or 0,
        "audit_logs_count": db.query(func.count(AuditLog.id)).scalar() or 0,
    }


@router.get("/users")
def list_users(user: User = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    rows = db.query(User).order_by(User.created_at.desc()).all()
    return [
        {
            "id": u.id,
            "email": u.email,
            "full_name": u.full_name,
            "phone": u.phone,
            "preferred_language": u.preferred_language,
            "role_code": u.role.code,
            "role_name_en": u.role.name_en,
            "department_id": u.department_id,
            "department_name_en": u.department.name_en if u.department else None,
            "is_active": u.is_active,
            "created_at": u.created_at.isoformat(),
        }
        for u in rows
    ]


@router.post("/users", status_code=status.HTTP_201_CREATED)
def create_user(payload: AdminUserCreate, admin: User = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=400, detail="Email already registered.")
    role = db.query(Role).filter(Role.code == payload.role_code).first()
    if not role:
        raise HTTPException(status_code=400, detail="Invalid role.")
    u = User(
        email=email,
        full_name=payload.full_name.strip(),
        password_hash=hash_password(payload.password),
        role_id=role.id,
        department_id=payload.department_id,
        region_id=payload.region_id,
        phone=payload.phone,
    )
    db.add(u)
    db.flush()
    db.add(AuditLog(
        actor_user_id=admin.id,
        actor_email=admin.email,
        action="admin_user_created",
        entity_type="user",
        entity_id=str(u.id),
        details_json={"email": u.email, "role": payload.role_code},
    ))
    db.commit()
    return {"id": u.id, "email": u.email, "role_code": payload.role_code}


@router.patch("/users/{target_id}/toggle")
def toggle_user_active(target_id: int, admin: User = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    target = db.get(User, target_id)
    if not target:
        raise HTTPException(status_code=404, detail="User not found.")
    if target.id == admin.id:
        raise HTTPException(status_code=400, detail="You cannot deactivate your own admin account.")
    target.is_active = not target.is_active
    db.add(AuditLog(
        actor_user_id=admin.id,
        actor_email=admin.email,
        action="admin_user_toggled",
        entity_type="user",
        entity_id=str(target.id),
        details_json={"is_active": target.is_active},
    ))
    db.commit()
    return {"id": target.id, "is_active": target.is_active}


@router.post("/departments", status_code=status.HTTP_201_CREATED)
def create_department(payload: AdminDepartmentCreate, admin: User = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    if db.query(Department).filter(Department.code == payload.code.strip().upper()).first():
        raise HTTPException(status_code=400, detail="Department code already exists.")
    dept = Department(
        code=payload.code.strip().upper(),
        name_en=payload.name_en.strip(),
        name_ta=payload.name_ta.strip(),
        jurisdiction_note=payload.jurisdiction_note.strip(),
        contact_email=payload.contact_email.strip(),
    )
    db.add(dept)
    db.flush()
    db.add(AuditLog(actor_user_id=admin.id, actor_email=admin.email, action="department_created", entity_type="department", entity_id=str(dept.id)))
    db.commit()
    return {"id": dept.id, "code": dept.code, "name_en": dept.name_en}


@router.post("/regions", status_code=status.HTTP_201_CREATED)
def create_region(payload: AdminRegionCreate, admin: User = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    if db.query(Region).filter(Region.code == payload.code.strip().upper()).first():
        raise HTTPException(status_code=400, detail="Region code already exists.")
    reg = Region(
        code=payload.code.strip().upper(),
        name_en=payload.name_en.strip(),
        name_ta=payload.name_ta.strip(),
        district=payload.district.strip(),
        state=payload.state.strip(),
        center_lat=payload.center_lat,
        center_lng=payload.center_lng,
        area_sqkm=payload.area_sqkm,
        population_est=payload.population_est,
        normal_rainfall_mm=payload.normal_rainfall_mm,
        provenance_status=payload.provenance_status,
        provenance_source=payload.provenance_source,
    )
    db.add(reg)
    db.flush()
    db.add(AuditLog(actor_user_id=admin.id, actor_email=admin.email, action="region_created", entity_type="region", entity_id=str(reg.id)))
    db.commit()
    return {"id": reg.id, "code": reg.code, "name_en": reg.name_en}


@router.patch("/data-sources/{source_id}")
def update_data_source(source_id: int, payload: AdminDataSourceUpdate, admin: User = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    src = db.get(DataSource, source_id)
    if not src:
        raise HTTPException(status_code=404, detail="Data source not found.")
    src.integration_status = payload.integration_status
    if payload.quality_notes is not None:
        src.quality_notes = payload.quality_notes
    if payload.is_active is not None:
        src.is_active = payload.is_active
    db.add(AuditLog(actor_user_id=admin.id, actor_email=admin.email, action="data_source_updated", entity_type="data_source", entity_id=str(src.id)))
    db.commit()
    return {"id": src.id, "integration_status": src.integration_status, "is_active": src.is_active}


@router.post("/reports/{report_id}/moderate")
def moderate_report(report_id: int, payload: ReportModerationRequest, admin: User = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    rpt = db.get(Report, report_id)
    if not rpt:
        raise HTTPException(status_code=404, detail="Report not found.")
    rpt.moderation_flag = payload.moderation_flag
    rpt.possible_duplicate_of_id = payload.possible_duplicate_of_id
    db.add(AuditLog(
        actor_user_id=admin.id,
        actor_email=admin.email,
        action="report_moderated",
        entity_type="report",
        entity_id=str(rpt.id),
        details_json={"flag": payload.moderation_flag, "note": payload.note},
    ))
    db.commit()
    return {"id": rpt.id, "moderation_flag": rpt.moderation_flag}


@router.get("/audit-logs")
def list_audit_logs(admin: User = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    rows = db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(100).all()
    return [
        {
            "id": a.id,
            "actor_email": a.actor_email,
            "action": a.action,
            "entity_type": a.entity_type,
            "entity_id": a.entity_id,
            "details": a.details_json,
            "ip_address": a.ip_address,
            "created_at": a.created_at.isoformat(),
        }
        for a in rows
    ]


@router.get("/config")
def list_config(admin: User = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    rows = db.query(SystemConfig).order_by(SystemConfig.key.asc()).all()
    return [
        {"key": c.key, "value_json": c.value_json, "description": c.description, "updated_at": c.updated_at.isoformat()}
        for c in rows
    ]


@router.put("/config/{key}")
def update_config(key: str, payload: SystemConfigUpdate, admin: User = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    cfg = db.query(SystemConfig).filter(SystemConfig.key == key).first()
    if not cfg:
        cfg = SystemConfig(key=key, value_json=payload.value_json, description=payload.description or "")
        db.add(cfg)
    else:
        cfg.value_json = payload.value_json
        if payload.description is not None:
            cfg.description = payload.description
    db.add(AuditLog(actor_user_id=admin.id, actor_email=admin.email, action="config_updated", entity_type="system_config", entity_id=key))
    db.commit()
    return {"key": cfg.key, "value_json": cfg.value_json}

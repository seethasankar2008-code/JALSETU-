from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import AuditLog, Role, User
from ..schemas import LoginRequest, ProfileUpdateRequest, RegisterRequest
from ..security import (
    check_rate_limit,
    create_access_token,
    get_current_user,
    hash_password,
    verify_password,
)

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


def _serialize_user(user: User) -> dict:
    return {
        "id": user.id,
        "email": user.email,
        "full_name": user.full_name,
        "phone": user.phone,
        "preferred_language": user.preferred_language,
        "role_code": user.role.code,
        "role_name_en": user.role.name_en,
        "role_name_ta": user.role.name_ta,
        "department_id": user.department_id,
        "department_name_en": user.department.name_en if user.department else None,
        "department_name_ta": user.department.name_ta if user.department else None,
        "region_id": user.region_id,
        "saved_locations_json": user.saved_locations_json or [],
        "is_active": user.is_active,
    }


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register_citizen(payload: RegisterRequest, request: Request, db: Session = Depends(get_db)):
    check_rate_limit(request, "register", limit=15, window_seconds=60)
    email = payload.email.strip().lower()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=400, detail="An account with this email already exists.")
    citizen_role = db.query(Role).filter(Role.code == "citizen").first()
    user = User(
        email=email,
        full_name=payload.full_name.strip(),
        phone=payload.phone,
        password_hash=hash_password(payload.password),
        preferred_language=payload.preferred_language,
        role_id=citizen_role.id,
    )
    db.add(user)
    db.flush()
    db.add(AuditLog(
        actor_user_id=user.id,
        actor_email=user.email,
        action="citizen_registered",
        entity_type="user",
        entity_id=str(user.id),
        ip_address=request.client.host if request.client else "",
    ))
    db.commit()
    db.refresh(user)
    token = create_access_token(user.id, user.role.code, user.email)
    return {"access_token": token, "token_type": "bearer", "user": _serialize_user(user)}


@router.post("/login")
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)):
    check_rate_limit(request, "login", limit=30, window_seconds=60)
    email = payload.email.strip().lower()
    user = db.query(User).filter(User.email == email).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="This account has been deactivated.")
    db.add(AuditLog(
        actor_user_id=user.id,
        actor_email=user.email,
        action="login_success",
        entity_type="user",
        entity_id=str(user.id),
        ip_address=request.client.host if request.client else "",
    ))
    db.commit()
    token = create_access_token(user.id, user.role.code, user.email)
    return {"access_token": token, "token_type": "bearer", "user": _serialize_user(user)}


@router.get("/me")
def me(user: User = Depends(get_current_user)):
    return _serialize_user(user)


@router.patch("/me")
def update_profile(payload: ProfileUpdateRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if payload.full_name is not None:
        user.full_name = payload.full_name.strip()
    if payload.phone is not None:
        user.phone = payload.phone.strip()
    if payload.preferred_language is not None:
        user.preferred_language = payload.preferred_language
    if payload.saved_locations_json is not None:
        user.saved_locations_json = payload.saved_locations_json[:20]
    db.commit()
    db.refresh(user)
    return _serialize_user(user)

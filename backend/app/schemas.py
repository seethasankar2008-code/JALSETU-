from __future__ import annotations

from datetime import datetime
from typing import Any, Literal, Optional
from pydantic import BaseModel, ConfigDict, Field


class LoginRequest(BaseModel):
    email: str = Field(min_length=4, max_length=180)
    password: str = Field(min_length=4, max_length=128)


class RegisterRequest(BaseModel):
    email: str = Field(min_length=4, max_length=180)
    full_name: str = Field(min_length=2, max_length=160)
    password: str = Field(min_length=8, max_length=128)
    phone: Optional[str] = Field(default=None, max_length=40)
    preferred_language: Literal["en", "ta"] = "en"


class ProfileUpdateRequest(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=160)
    phone: Optional[str] = Field(default=None, max_length=40)
    preferred_language: Optional[Literal["en", "ta"]] = None
    saved_locations_json: Optional[list[dict[str, Any]]] = None


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    email: str
    full_name: str
    phone: Optional[str] = None
    preferred_language: str
    role_code: str
    role_name_en: str
    role_name_ta: str
    department_id: Optional[int] = None
    department_name_en: Optional[str] = None
    region_id: Optional[int] = None
    saved_locations_json: list[dict[str, Any]] = []
    is_active: bool


class SimulationRequest(BaseModel):
    region_id: int = 1
    scenario_name: str = Field(default="Custom Scenario", min_length=2, max_length=180)
    scenario_preset: str = "custom"
    horizon_months: int = Field(default=12, ge=3, le=36)
    rainfall_change_pct: float = Field(default=0.0, ge=-70.0, le=80.0)
    demand_change_pct: float = Field(default=0.0, ge=-50.0, le=100.0)
    gw_extraction_change_pct: float = Field(default=0.0, ge=-60.0, le=100.0)
    recharge_intervention_pct: float = Field(default=0.0, ge=0.0, le=100.0)
    lake_restoration_pct: float = Field(default=0.0, ge=0.0, le=60.0)
    conservation_savings_pct: float = Field(default=0.0, ge=0.0, le=45.0)
    population_growth_pct: float = Field(default=0.0, ge=0.0, le=50.0)
    save: bool = True


class WaterQualityCreate(BaseModel):
    region_id: int
    report_id: Optional[int] = None
    station_name: str = Field(min_length=2, max_length=180)
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    observed_at: Optional[datetime] = None
    ph: Optional[float] = Field(default=None, ge=0, le=14)
    turbidity_ntu: Optional[float] = Field(default=None, ge=0, le=5000)
    tds_mg_l: Optional[float] = Field(default=None, ge=0, le=20000)
    dissolved_oxygen_mg_l: Optional[float] = Field(default=None, ge=0, le=25)
    electrical_conductivity_us_cm: Optional[float] = Field(default=None, ge=0, le=50000)
    microbial_status: Optional[str] = "not_tested"
    lab_reference: Optional[str] = ""
    provenance_status: Literal["measured", "imported", "manually_verified", "demonstration"] = "manually_verified"
    source_name: str = Field(default="Authorized Manual Lab Entry", min_length=2, max_length=240)


class GroundwaterCreate(BaseModel):
    region_id: int
    station_code: str = Field(min_length=2, max_length=60)
    station_name: str = Field(min_length=2, max_length=180)
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    observed_date: datetime
    depth_to_water_m_bgl: float = Field(ge=0, le=500)
    rainfall_mm: Optional[float] = Field(default=None, ge=0, le=2000)
    aquifer_zone: str = ""
    provenance_status: Literal["measured", "imported", "manually_verified", "demonstration"] = "manually_verified"
    source_name: str = Field(default="Manual Verified Observation", min_length=2, max_length=240)
    notes: str = ""


class ReportStatusUpdate(BaseModel):
    new_status: Literal[
        "submitted",
        "under_review",
        "verified",
        "assigned",
        "in_progress",
        "resolved",
        "rejected",
        "reopened",
    ]
    note: str = Field(default="", max_length=1200)
    verification_notes: Optional[str] = None
    field_inspection_notes: Optional[str] = None
    action_taken_notes: Optional[str] = None
    rejection_reason: Optional[str] = None


class ReportAssignRequest(BaseModel):
    department_id: int
    officer_user_id: Optional[int] = None
    note: str = Field(default="", max_length=800)


class ReportModerationRequest(BaseModel):
    moderation_flag: Literal["clean", "duplicate_suspect", "spam_suspect", "under_moderation"]
    possible_duplicate_of_id: Optional[int] = None
    note: str = ""


class TranslateRequest(BaseModel):
    target_language: Literal["en", "ta"]


class AdminUserCreate(BaseModel):
    email: str = Field(min_length=4, max_length=180)
    full_name: str = Field(min_length=2, max_length=160)
    password: str = Field(min_length=8, max_length=128)
    role_code: Literal["citizen", "officer", "authority", "admin"]
    department_id: Optional[int] = None
    region_id: Optional[int] = None
    phone: Optional[str] = None


class AdminDepartmentCreate(BaseModel):
    code: str = Field(min_length=2, max_length=40)
    name_en: str = Field(min_length=2, max_length=160)
    name_ta: str = Field(min_length=2, max_length=200)
    jurisdiction_note: str = ""
    contact_email: str = ""


class AdminRegionCreate(BaseModel):
    code: str = Field(min_length=2, max_length=40)
    name_en: str = Field(min_length=2, max_length=160)
    name_ta: str = Field(min_length=2, max_length=200)
    district: str = Field(min_length=2, max_length=100)
    state: str = "Tamil Nadu"
    center_lat: float = Field(ge=-90, le=90)
    center_lng: float = Field(ge=-180, le=180)
    area_sqkm: Optional[float] = None
    population_est: Optional[int] = None
    normal_rainfall_mm: Optional[float] = None
    provenance_status: str = "manual_import"
    provenance_source: str = "Admin Registry"


class AdminDataSourceUpdate(BaseModel):
    integration_status: Literal["integrated_reference", "csv_import_ready", "integration_pending", "demonstration_only"]
    quality_notes: Optional[str] = None
    is_active: Optional[bool] = None


class SystemConfigUpdate(BaseModel):
    value_json: Any
    description: Optional[str] = None

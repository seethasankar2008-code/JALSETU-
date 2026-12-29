from __future__ import annotations

from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship

from .database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Role(Base):
    __tablename__ = "roles"
    id = Column(Integer, primary_key=True)
    code = Column(String(40), unique=True, nullable=False, index=True)  # citizen, officer, authority, admin
    name_en = Column(String(100), nullable=False)
    name_ta = Column(String(120), nullable=False)
    description = Column(Text, default="")
    users = relationship("User", back_populates="role")


class Department(Base):
    __tablename__ = "departments"
    id = Column(Integer, primary_key=True)
    code = Column(String(40), unique=True, nullable=False, index=True)
    name_en = Column(String(160), nullable=False)
    name_ta = Column(String(200), nullable=False)
    jurisdiction_note = Column(Text, default="")
    contact_email = Column(String(160), default="")
    is_active = Column(Boolean, default=True, nullable=False)
    users = relationship("User", back_populates="department")
    assignments = relationship("Assignment", back_populates="department")


class Region(Base):
    __tablename__ = "regions"
    id = Column(Integer, primary_key=True)
    code = Column(String(40), unique=True, nullable=False, index=True)
    name_en = Column(String(160), nullable=False)
    name_ta = Column(String(200), nullable=False)
    district = Column(String(100), nullable=False)
    state = Column(String(100), nullable=False, default="Tamil Nadu")
    center_lat = Column(Float, nullable=False)
    center_lng = Column(Float, nullable=False)
    bbox_json = Column(JSON, nullable=True)  # [minLat, minLng, maxLat, maxLng]
    area_sqkm = Column(Float, nullable=True)
    population_est = Column(Integer, nullable=True)
    normal_rainfall_mm = Column(Float, nullable=True)
    aquifer_type_en = Column(String(200), default="")
    aquifer_type_ta = Column(String(240), default="")
    provenance_status = Column(String(40), nullable=False, default="verified_reference")
    provenance_source = Column(String(240), nullable=False, default="IMD / CGWB / OpenStreetMap")
    is_pilot = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True)
    email = Column(String(180), unique=True, nullable=False, index=True)
    full_name = Column(String(160), nullable=False)
    phone = Column(String(40), nullable=True)
    password_hash = Column(String(255), nullable=False)
    preferred_language = Column(String(8), default="en", nullable=False)
    role_id = Column(Integer, ForeignKey("roles.id"), nullable=False)
    department_id = Column(Integer, ForeignKey("departments.id"), nullable=True)
    region_id = Column(Integer, ForeignKey("regions.id"), nullable=True)
    saved_locations_json = Column(JSON, default=list, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    role = relationship("Role", back_populates="users")
    department = relationship("Department", back_populates="users")
    region = relationship("Region")


class DataSource(Base):
    __tablename__ = "data_sources"
    id = Column(Integer, primary_key=True)
    code = Column(String(60), unique=True, nullable=False, index=True)
    name = Column(String(200), nullable=False)
    provider = Column(String(180), nullable=False)
    source_type = Column(String(60), nullable=False)  # government_reference, satellite, open_gis, manual_import, demonstration, sensor_optional
    integration_status = Column(String(40), nullable=False)  # integrated_reference, csv_import_ready, integration_pending, demonstration_only
    url = Column(String(300), default="")
    license_info = Column(String(200), default="")
    update_frequency = Column(String(120), default="")
    geographic_coverage = Column(String(200), default="")
    quality_notes = Column(Text, default="")
    last_ingested_at = Column(DateTime(timezone=True), nullable=True)
    is_active = Column(Boolean, default=True, nullable=False)


class GisLocation(Base):
    __tablename__ = "gis_locations"
    id = Column(Integer, primary_key=True)
    region_id = Column(Integer, ForeignKey("regions.id"), nullable=False, index=True)
    name_en = Column(String(180), nullable=False)
    name_ta = Column(String(220), nullable=False)
    location_type = Column(String(60), nullable=False, index=True)  # recharge_site, risk_zone, observation_station, community_point
    lat = Column(Float, nullable=False)
    lng = Column(Float, nullable=False)
    geojson_geom = Column(JSON, nullable=True)
    risk_level = Column(String(20), nullable=True)  # low, moderate, high, critical
    provenance_status = Column(String(40), nullable=False, default="demonstration")
    source_name = Column(String(200), nullable=False, default="Pilot Demonstration Layer")
    observed_at = Column(DateTime(timezone=True), nullable=True)
    metadata_json = Column(JSON, default=dict, nullable=False)


class WaterBody(Base):
    __tablename__ = "water_bodies"
    id = Column(Integer, primary_key=True)
    region_id = Column(Integer, ForeignKey("regions.id"), nullable=False, index=True)
    code = Column(String(60), unique=True, nullable=False)
    name_en = Column(String(180), nullable=False)
    name_ta = Column(String(220), nullable=False)
    body_type = Column(String(50), nullable=False)  # reservoir, lake, pond, river, canal
    river_basin = Column(String(120), default="")
    lat = Column(Float, nullable=False)
    lng = Column(Float, nullable=False)
    full_capacity_mcft = Column(Float, nullable=True)
    current_storage_mcft = Column(Float, nullable=True)
    surface_area_sqkm = Column(Float, nullable=True)
    ftl_ft = Column(Float, nullable=True)
    managing_authority = Column(String(160), default="WRD Tamil Nadu / CMWSSB")
    storage_status = Column(String(40), nullable=False, default="demonstration")  # verified_reference, measured, imported, demonstration, unavailable
    capacity_provenance = Column(String(40), nullable=False, default="verified_reference")
    source_name = Column(String(240), nullable=False, default="WRD Tamil Nadu / CMWSSB public reference")
    observed_at = Column(DateTime(timezone=True), nullable=True)
    polygon_geojson = Column(JSON, nullable=True)
    notes_en = Column(Text, default="")
    notes_ta = Column(Text, default="")


class WaterInfrastructure(Base):
    __tablename__ = "water_infrastructure"
    id = Column(Integer, primary_key=True)
    region_id = Column(Integer, ForeignKey("regions.id"), nullable=False, index=True)
    name_en = Column(String(180), nullable=False)
    name_ta = Column(String(220), nullable=False)
    infra_type = Column(String(60), nullable=False)  # treatment_plant, pumping_station, overhead_tank, check_dam, recharge_shaft, pipeline_node
    lat = Column(Float, nullable=False)
    lng = Column(Float, nullable=False)
    capacity_note = Column(String(160), default="")
    operational_status = Column(String(40), default="unverified")  # operational, maintenance, unverified, unavailable
    provenance_status = Column(String(40), nullable=False, default="demonstration")
    source_name = Column(String(200), nullable=False, default="Pilot Demonstration Inventory")
    last_verified_at = Column(DateTime(timezone=True), nullable=True)


class Report(Base):
    __tablename__ = "reports"
    id = Column(Integer, primary_key=True)
    tracking_code = Column(String(40), unique=True, nullable=False, index=True)
    region_id = Column(Integer, ForeignKey("regions.id"), nullable=False, index=True)
    reporter_user_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    is_anonymous = Column(Boolean, default=True, nullable=False)

    category = Column(String(60), nullable=False, index=True)
    # pollution, drinking_supply, scarcity, leakage, groundwater, damaged_infra, sewage, other

    # Original citizen-submitted text preserved verbatim (Override B.7)
    original_language = Column(String(12), nullable=False, default="en")
    original_description = Column(Text, nullable=False)

    # Separate translation storage with metadata (never fabricated)
    translated_description = Column(Text, nullable=True)
    translated_language = Column(String(12), nullable=True)
    translation_provider = Column(String(100), nullable=True)
    translation_model = Column(String(120), nullable=True)
    translation_status = Column(String(40), nullable=False, default="not_requested")  # not_requested, completed, unavailable, failed
    translated_at = Column(DateTime(timezone=True), nullable=True)

    # Location (public endpoints round/mask sensitive coords if configured)
    lat = Column(Float, nullable=False)
    lng = Column(Float, nullable=False)
    location_label = Column(String(240), default="")
    is_sensitive_location = Column(Boolean, default=False, nullable=False)

    # Optional private contact details (never exposed publicly)
    contact_name = Column(String(120), nullable=True)
    contact_phone_or_email = Column(String(160), nullable=True)

    input_mode = Column(String(30), nullable=False, default="text")  # text, voice, mixed
    voice_language = Column(String(20), nullable=True)
    observed_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    # Workflow status: submitted, under_review, verified, assigned, in_progress, resolved, rejected, reopened
    status = Column(String(30), nullable=False, default="submitted", index=True)
    priority_level = Column(String(20), nullable=False, default="moderate", index=True)  # low, moderate, high, critical
    priority_score = Column(Float, nullable=False, default=40.0)
    priority_rationale_json = Column(JSON, default=list, nullable=False)

    verification_notes = Column(Text, default="")
    field_inspection_notes = Column(Text, default="")
    action_taken_notes = Column(Text, default="")
    rejection_reason = Column(Text, default="")

    possible_duplicate_of_id = Column(Integer, ForeignKey("reports.id"), nullable=True)
    moderation_flag = Column(String(40), nullable=True)  # clean, duplicate_suspect, spam_suspect, under_moderation

    provenance_status = Column(String(40), nullable=False, default="citizen_reported")  # citizen_reported, demonstration
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)
    resolved_at = Column(DateTime(timezone=True), nullable=True)

    region = relationship("Region")
    images = relationship("ReportImage", back_populates="report", cascade="all, delete-orphan")
    history = relationship("ReportStatusHistory", back_populates="report", cascade="all, delete-orphan", order_by="ReportStatusHistory.created_at")
    ai_assessments = relationship("AIAssessment", back_populates="report", cascade="all, delete-orphan")
    assignments = relationship("Assignment", back_populates="report", cascade="all, delete-orphan")
    tracking_credential = relationship("AnonymousTrackingCredential", back_populates="report", uselist=False, cascade="all, delete-orphan")

    __table_args__ = (
        Index("ix_reports_geo", "lat", "lng"),
    )


class AnonymousTrackingCredential(Base):
    __tablename__ = "anonymous_tracking_credentials"
    id = Column(Integer, primary_key=True)
    report_id = Column(Integer, ForeignKey("reports.id", ondelete="CASCADE"), unique=True, nullable=False)
    token_hash = Column(String(128), unique=True, nullable=False, index=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    last_accessed_at = Column(DateTime(timezone=True), nullable=True)

    report = relationship("Report", back_populates="tracking_credential")


class ReportImage(Base):
    __tablename__ = "report_images"
    id = Column(Integer, primary_key=True)
    report_id = Column(Integer, ForeignKey("reports.id", ondelete="CASCADE"), nullable=False, index=True)
    stored_filename = Column(String(255), nullable=False)
    original_filename = Column(String(255), nullable=False)
    content_type = Column(String(80), nullable=False)
    file_size_bytes = Column(Integer, nullable=False)
    public_url = Column(String(300), nullable=False)
    uploaded_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    report = relationship("Report", back_populates="images")


class ReportStatusHistory(Base):
    __tablename__ = "report_status_history"
    id = Column(Integer, primary_key=True)
    report_id = Column(Integer, ForeignKey("reports.id", ondelete="CASCADE"), nullable=False, index=True)
    previous_status = Column(String(30), nullable=True)
    new_status = Column(String(30), nullable=False)
    note = Column(Text, default="")
    actor_user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    actor_role = Column(String(40), default="system")
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    report = relationship("Report", back_populates="history")


class AIAssessment(Base):
    __tablename__ = "ai_assessments"
    id = Column(Integer, primary_key=True)
    report_id = Column(Integer, ForeignKey("reports.id", ondelete="CASCADE"), nullable=False, index=True)
    image_id = Column(Integer, ForeignKey("report_images.id", ondelete="SET NULL"), nullable=True)
    engine_type = Column(String(60), nullable=False)  # opencv_cv_features, gemini_vision, rule_based_priority
    provider = Column(String(120), nullable=False)
    model_name = Column(String(160), nullable=False)
    model_version = Column(String(60), default="")
    execution_status = Column(String(40), nullable=False)  # executed, unavailable, failed
    possible_category = Column(String(80), nullable=True)
    confidence_score = Column(Float, nullable=True)  # null when model does not emit calibrated probability
    indicators_json = Column(JSON, default=list, nullable=False)
    metrics_json = Column(JSON, default=dict, nullable=False)
    preliminary_summary_en = Column(Text, default="")
    preliminary_summary_ta = Column(Text, default="")
    limitations_en = Column(Text, default="")
    limitations_ta = Column(Text, default="")
    recommended_steps_json = Column(JSON, default=list, nullable=False)
    error_message = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    report = relationship("Report", back_populates="ai_assessments")


class Assignment(Base):
    __tablename__ = "assignments"
    id = Column(Integer, primary_key=True)
    report_id = Column(Integer, ForeignKey("reports.id", ondelete="CASCADE"), nullable=False, index=True)
    department_id = Column(Integer, ForeignKey("departments.id"), nullable=False)
    officer_user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    assigned_by_user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    note = Column(Text, default="")
    assigned_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)

    report = relationship("Report", back_populates="assignments")
    department = relationship("Department", back_populates="assignments")
    officer = relationship("User", foreign_keys=[officer_user_id])


class GroundwaterObservation(Base):
    __tablename__ = "groundwater_observations"
    id = Column(Integer, primary_key=True)
    region_id = Column(Integer, ForeignKey("regions.id"), nullable=False, index=True)
    station_code = Column(String(60), nullable=False, index=True)
    station_name = Column(String(180), nullable=False)
    lat = Column(Float, nullable=False)
    lng = Column(Float, nullable=False)
    observed_date = Column(DateTime(timezone=True), nullable=False, index=True)
    depth_to_water_m_bgl = Column(Float, nullable=False)  # metres below ground level
    rainfall_mm = Column(Float, nullable=True)
    aquifer_zone = Column(String(120), default="")
    provenance_status = Column(String(40), nullable=False, default="demonstration")  # measured, imported, manually_verified, demonstration
    verification_status = Column(String(40), nullable=False, default="demonstration")  # verified, pending_review, demonstration
    source_name = Column(String(240), nullable=False, default="Demonstration Pilot Dataset")
    ingested_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    notes = Column(Text, default="")


class WaterQualityMeasurement(Base):
    __tablename__ = "water_quality_measurements"
    id = Column(Integer, primary_key=True)
    region_id = Column(Integer, ForeignKey("regions.id"), nullable=False, index=True)
    report_id = Column(Integer, ForeignKey("reports.id", ondelete="SET NULL"), nullable=True)
    station_name = Column(String(180), nullable=False)
    lat = Column(Float, nullable=False)
    lng = Column(Float, nullable=False)
    observed_at = Column(DateTime(timezone=True), nullable=False, index=True)

    ph = Column(Float, nullable=True)
    turbidity_ntu = Column(Float, nullable=True)
    tds_mg_l = Column(Float, nullable=True)
    dissolved_oxygen_mg_l = Column(Float, nullable=True)
    electrical_conductivity_us_cm = Column(Float, nullable=True)
    microbial_status = Column(String(60), nullable=True)  # not_tested, absent, detected_coliform, ecoli_suspected, lab_pending
    lab_reference = Column(String(160), nullable=True)
    exceedances_json = Column(JSON, default=list, nullable=False)

    provenance_status = Column(String(40), nullable=False, default="demonstration")  # measured, imported, manually_verified, demonstration
    verification_status = Column(String(40), nullable=False, default="demonstration")
    source_name = Column(String(240), nullable=False, default="Demonstration Lab Record")
    ingested_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    recorded_by_user_id = Column(Integer, ForeignKey("users.id"), nullable=True)


class DigitalTwinModel(Base):
    __tablename__ = "digital_twin_models"
    id = Column(Integer, primary_key=True)
    region_id = Column(Integer, ForeignKey("regions.id"), unique=True, nullable=False)
    model_name = Column(String(180), nullable=False)
    model_version = Column(String(40), nullable=False, default="1.0-water-balance")
    baseline_storage_mcm = Column(Float, nullable=False)
    max_storage_mcm = Column(Float, nullable=False)
    baseline_rainfall_mm_yr = Column(Float, nullable=False)
    catchment_area_sqkm = Column(Float, nullable=False)
    runoff_coeff = Column(Float, nullable=False, default=0.22)
    recharge_coeff = Column(Float, nullable=False, default=0.14)
    evap_loss_rate_monthly = Column(Float, nullable=False, default=0.025)
    baseline_demand_mcm_mo = Column(Float, nullable=False)
    gw_extraction_mcm_mo = Column(Float, nullable=False)
    baseline_gw_depth_m = Column(Float, nullable=False)
    specific_yield = Column(Float, nullable=False, default=0.03)
    assumptions_json = Column(JSON, default=list, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class SimulationScenario(Base):
    __tablename__ = "simulation_scenarios"
    id = Column(Integer, primary_key=True)
    region_id = Column(Integer, ForeignKey("regions.id"), nullable=False, index=True)
    twin_model_id = Column(Integer, ForeignKey("digital_twin_models.id"), nullable=False)
    created_by_user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    scenario_name = Column(String(180), nullable=False)
    scenario_preset = Column(String(60), nullable=True)  # custom, drought, high_demand, recharge_push, lake_restoration, conservation, pop_growth
    parameters_json = Column(JSON, nullable=False)
    horizon_months = Column(Integer, nullable=False, default=12)
    provenance_status = Column(String(40), nullable=False, default="simulated")
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    results = relationship("SimulationResult", back_populates="scenario", uselist=False, cascade="all, delete-orphan")


class SimulationResult(Base):
    __tablename__ = "simulation_results"
    id = Column(Integer, primary_key=True)
    scenario_id = Column(Integer, ForeignKey("simulation_scenarios.id", ondelete="CASCADE"), unique=True, nullable=False)
    summary_json = Column(JSON, nullable=False)
    timeseries_json = Column(JSON, nullable=False)
    interventions_json = Column(JSON, default=list, nullable=False)
    risk_level = Column(String(20), nullable=False)
    computed_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    scenario = relationship("SimulationScenario", back_populates="results")


class Notification(Base):
    __tablename__ = "notifications"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title_en = Column(String(200), nullable=False)
    title_ta = Column(String(240), nullable=False)
    message_en = Column(Text, nullable=False)
    message_ta = Column(Text, nullable=False)
    severity = Column(String(20), default="info", nullable=False)  # info, success, warning, critical
    related_report_id = Column(Integer, ForeignKey("reports.id", ondelete="SET NULL"), nullable=True)
    is_read = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class AuditLog(Base):
    __tablename__ = "audit_logs"
    id = Column(Integer, primary_key=True)
    actor_user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    actor_email = Column(String(180), default="anonymous")
    action = Column(String(100), nullable=False, index=True)
    entity_type = Column(String(80), nullable=False)
    entity_id = Column(String(80), default="")
    details_json = Column(JSON, default=dict, nullable=False)
    ip_address = Column(String(80), default="")
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)


class SystemConfig(Base):
    __tablename__ = "system_config"
    id = Column(Integer, primary_key=True)
    key = Column(String(100), unique=True, nullable=False)
    value_json = Column(JSON, nullable=False)
    description = Column(Text, default="")
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)
    __table_args__ = (UniqueConstraint("key", name="uq_system_config_key"),)


class VisionScan(Base):
    __tablename__ = "vision_scans"
    id = Column(Integer, primary_key=True)
    scan_code = Column(String(40), unique=True, nullable=False, index=True)
    region_id = Column(Integer, ForeignKey("regions.id"), nullable=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)

    source_type = Column(String(32), nullable=False, default="surface_water")  # surface_water | groundwater
    capture_mode = Column(String(24), nullable=False, default="upload")  # camera | upload
    sample_label = Column(String(180), default="")
    container_notes = Column(String(240), default="")

    stored_filename = Column(String(255), nullable=False)
    original_filename = Column(String(255), nullable=False)
    content_type = Column(String(80), nullable=False)
    file_size_bytes = Column(Integer, nullable=False)
    image_url = Column(String(300), nullable=False)

    quality_status = Column(String(24), nullable=False)  # pass | warning | rejected
    quality_json = Column(JSON, nullable=False)
    features_json = Column(JSON, nullable=True)

    predicted_class = Column(String(64), nullable=True, index=True)
    classifier_name = Column(String(140), default="")
    classifier_version = Column(String(40), default="")
    model_status = Column(String(40), default="rule_based_prototype")
    is_trained_ml_model = Column(Boolean, default=False, nullable=False)
    confidence_score = Column(Float, nullable=True)  # null unless trained calibrated ML model

    classification_json = Column(JSON, nullable=True)
    optional_ai_json = Column(JSON, nullable=True)
    limitations_en = Column(Text, default="")
    limitations_ta = Column(Text, default="")
    opencv_version = Column(String(40), default="")
    provenance_status = Column(String(40), nullable=False, default="estimated")
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)

    region = relationship("Region")

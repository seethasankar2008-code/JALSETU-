from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func
from sqlalchemy.orm import Session

from ..config import settings
from ..database import get_db
from ..models import (
    DataSource,
    Department,
    DigitalTwinModel,
    GisLocation,
    GroundwaterObservation,
    Region,
    Report,
    WaterBody,
    WaterInfrastructure,
    WaterQualityMeasurement,
)
from ..services.intelligence import analyze_groundwater_trends, compute_community_water_security
from ..services.translation import get_translation_status

router = APIRouter(prefix="/api/public", tags=["Public & GIS"])


@router.get("/overview")
def public_overview(db: Session = Depends(get_db)):
    total_reports = db.query(func.count(Report.id)).scalar() or 0
    resolved_reports = db.query(func.count(Report.id)).filter(Report.status == "resolved").scalar() or 0
    pending_reports = db.query(func.count(Report.id)).filter(
        Report.status.in_(["submitted", "under_review", "verified", "assigned", "in_progress", "reopened"])
    ).scalar() or 0
    water_bodies = db.query(WaterBody).all()
    total_cap_mcft = sum(wb.full_capacity_mcft or 0 for wb in water_bodies)
    total_curr_mcft = sum(wb.current_storage_mcft or 0 for wb in water_bodies)
    gw_count = db.query(func.count(GroundwaterObservation.id)).scalar() or 0
    wq_count = db.query(func.count(WaterQualityMeasurement.id)).scalar() or 0

    return {
        "app_name": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "software_only": True,
        "hardware_connected": False,
        "translation_status": get_translation_status(),
        "gemini_vision_configured": bool(settings.GEMINI_API_KEY),
        "database_backend": "sqlite_local" if settings.DATABASE_URL.startswith("sqlite") else "postgresql",
        "metrics": {
            "regions_count": db.query(func.count(Region.id)).scalar() or 0,
            "water_bodies_count": len(water_bodies),
            "total_capacity_mcft": round(total_cap_mcft, 1),
            "current_storage_mcft_demo": round(total_curr_mcft, 1),
            "storage_fill_pct_demo": round((total_curr_mcft / total_cap_mcft * 100.0), 1) if total_cap_mcft else 0.0,
            "groundwater_observations_count": gw_count,
            "water_quality_records_count": wq_count,
            "total_reports": total_reports,
            "pending_reports": pending_reports,
            "resolved_reports": resolved_reports,
        },
        "provenance_note": "Reservoir capacities & coordinates are verified public references; storage levels, groundwater time series, lab records, and demo reports are visibly tagged 'demonstration'.",
    }


@router.get("/regions")
def list_regions(db: Session = Depends(get_db)):
    rows = db.query(Region).order_by(Region.is_pilot.desc(), Region.id.asc()).all()
    return [
        {
            "id": r.id,
            "code": r.code,
            "name_en": r.name_en,
            "name_ta": r.name_ta,
            "district": r.district,
            "state": r.state,
            "center_lat": r.center_lat,
            "center_lng": r.center_lng,
            "bbox_json": r.bbox_json,
            "area_sqkm": r.area_sqkm,
            "population_est": r.population_est,
            "normal_rainfall_mm": r.normal_rainfall_mm,
            "aquifer_type_en": r.aquifer_type_en,
            "aquifer_type_ta": r.aquifer_type_ta,
            "provenance_status": r.provenance_status,
            "provenance_source": r.provenance_source,
            "is_pilot": r.is_pilot,
        }
        for r in rows
    ]


@router.get("/departments")
def list_departments_public(db: Session = Depends(get_db)):
    rows = db.query(Department).filter(Department.is_active == True).all()
    return [
        {
            "id": d.id,
            "code": d.code,
            "name_en": d.name_en,
            "name_ta": d.name_ta,
            "jurisdiction_note": d.jurisdiction_note,
        }
        for d in rows
    ]


@router.get("/data-sources")
def list_data_sources(db: Session = Depends(get_db)):
    rows = db.query(DataSource).order_by(DataSource.id.asc()).all()
    return [
        {
            "id": s.id,
            "code": s.code,
            "name": s.name,
            "provider": s.provider,
            "source_type": s.source_type,
            "integration_status": s.integration_status,
            "url": s.url,
            "license_info": s.license_info,
            "update_frequency": s.update_frequency,
            "geographic_coverage": s.geographic_coverage,
            "quality_notes": s.quality_notes,
            "last_ingested_at": s.last_ingested_at.isoformat() if s.last_ingested_at else None,
            "is_active": s.is_active,
        }
        for s in rows
    ]


@router.get("/gis/features")
def get_gis_features(
    region_id: int | None = Query(default=None),
    category: str | None = Query(default=None),
    status: str | None = Query(default=None),
    db: Session = Depends(get_db),
):
    """Returns a unified GeoJSON FeatureCollection covering reservoirs, groundwater, WQ, infra, zones, and non-PII reports."""
    features: list[dict] = []

    wb_q = db.query(WaterBody)
    if region_id:
        wb_q = wb_q.filter(WaterBody.region_id == region_id)
    for wb in wb_q.all():
        fill_pct = round(wb.current_storage_mcft / wb.full_capacity_mcft * 100.0, 1) if wb.full_capacity_mcft and wb.current_storage_mcft is not None else None
        features.append({
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": [wb.lng, wb.lat]},
            "properties": {
                "layer": "water_body",
                "id": f"wb-{wb.id}",
                "region_id": wb.region_id,
                "name_en": wb.name_en,
                "name_ta": wb.name_ta,
                "body_type": wb.body_type,
                "river_basin": wb.river_basin,
                "full_capacity_mcft": wb.full_capacity_mcft,
                "current_storage_mcft": wb.current_storage_mcft,
                "fill_pct": fill_pct,
                "surface_area_sqkm": wb.surface_area_sqkm,
                "managing_authority": wb.managing_authority,
                "provenance_status": wb.storage_status,
                "capacity_provenance": wb.capacity_provenance,
                "source_name": wb.source_name,
                "notes_en": wb.notes_en,
                "notes_ta": wb.notes_ta,
            },
        })
        if wb.polygon_geojson:
            features.append({
                "type": "Feature",
                "geometry": wb.polygon_geojson,
                "properties": {
                    "layer": "water_body_polygon",
                    "id": f"wbp-{wb.id}",
                    "region_id": wb.region_id,
                    "name_en": wb.name_en,
                    "name_ta": wb.name_ta,
                    "provenance_status": "demonstration",
                    "source_name": "Schematic approximate footprint for pilot visualization (not survey boundary)",
                },
            })

    # Latest groundwater observation per station
    gw_q = db.query(GroundwaterObservation)
    if region_id:
        gw_q = gw_q.filter(GroundwaterObservation.region_id == region_id)
    latest_by_station: dict[str, GroundwaterObservation] = {}
    for obs in gw_q.order_by(GroundwaterObservation.observed_date.asc()).all():
        latest_by_station[obs.station_code] = obs
    for obs in latest_by_station.values():
        risk = "critical" if obs.depth_to_water_m_bgl >= 18 else "high" if obs.depth_to_water_m_bgl >= 12 else "moderate" if obs.depth_to_water_m_bgl >= 7 else "low"
        features.append({
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": [obs.lng, obs.lat]},
            "properties": {
                "layer": "groundwater",
                "id": f"gw-{obs.station_code}",
                "region_id": obs.region_id,
                "station_code": obs.station_code,
                "name_en": obs.station_name,
                "name_ta": obs.station_name,
                "depth_to_water_m_bgl": obs.depth_to_water_m_bgl,
                "aquifer_zone": obs.aquifer_zone,
                "risk_level": risk,
                "observed_at": obs.observed_date.isoformat(),
                "provenance_status": obs.provenance_status,
                "source_name": obs.source_name,
            },
        })

    # Water quality points
    wq_q = db.query(WaterQualityMeasurement)
    if region_id:
        wq_q = wq_q.filter(WaterQualityMeasurement.region_id == region_id)
    for wq in wq_q.all():
        features.append({
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": [wq.lng, wq.lat]},
            "properties": {
                "layer": "water_quality",
                "id": f"wq-{wq.id}",
                "region_id": wq.region_id,
                "name_en": wq.station_name,
                "name_ta": wq.station_name,
                "ph": wq.ph,
                "turbidity_ntu": wq.turbidity_ntu,
                "tds_mg_l": wq.tds_mg_l,
                "dissolved_oxygen_mg_l": wq.dissolved_oxygen_mg_l,
                "microbial_status": wq.microbial_status,
                "exceedances_count": len(wq.exceedances_json or []),
                "observed_at": wq.observed_at.isoformat(),
                "provenance_status": wq.provenance_status,
                "source_name": wq.source_name,
            },
        })

    # Infrastructure
    inf_q = db.query(WaterInfrastructure)
    if region_id:
        inf_q = inf_q.filter(WaterInfrastructure.region_id == region_id)
    for inf in inf_q.all():
        features.append({
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": [inf.lng, inf.lat]},
            "properties": {
                "layer": "infrastructure",
                "id": f"inf-{inf.id}",
                "region_id": inf.region_id,
                "name_en": inf.name_en,
                "name_ta": inf.name_ta,
                "infra_type": inf.infra_type,
                "capacity_note": inf.capacity_note,
                "operational_status": inf.operational_status,
                "provenance_status": inf.provenance_status,
                "source_name": inf.source_name,
            },
        })

    # Recharge sites & risk zones
    gl_q = db.query(GisLocation)
    if region_id:
        gl_q = gl_q.filter(GisLocation.region_id == region_id)
    for gl in gl_q.all():
        features.append({
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": [gl.lng, gl.lat]},
            "properties": {
                "layer": gl.location_type,  # recharge_site or risk_zone
                "id": f"gl-{gl.id}",
                "region_id": gl.region_id,
                "name_en": gl.name_en,
                "name_ta": gl.name_ta,
                "risk_level": gl.risk_level,
                "provenance_status": gl.provenance_status,
                "source_name": gl.source_name,
                "metadata": gl.metadata_json,
            },
        })

    # Public non-PII citizen reports (no contact details ever exposed!)
    rp_q = db.query(Report).filter(Report.moderation_flag.is_(None) | (Report.moderation_flag != "spam_suspect"))
    if region_id:
        rp_q = rp_q.filter(Report.region_id == region_id)
    if category:
        rp_q = rp_q.filter(Report.category == category)
    if status:
        rp_q = rp_q.filter(Report.status == status)
    for rpt in rp_q.all():
        lat = round(rpt.lat, 2) if rpt.is_sensitive_location else rpt.lat
        lng = round(rpt.lng, 2) if rpt.is_sensitive_location else rpt.lng
        features.append({
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": [lng, lat]},
            "properties": {
                "layer": "report",
                "id": f"rpt-{rpt.id}",
                "report_id": rpt.id,
                "tracking_code": rpt.tracking_code,
                "region_id": rpt.region_id,
                "category": rpt.category,
                "status": rpt.status,
                "priority_level": rpt.priority_level,
                "priority_score": rpt.priority_score,
                "location_label": rpt.location_label,
                "original_language": rpt.original_language,
                "summary_preview": (rpt.original_description[:140] + "...") if len(rpt.original_description) > 140 else rpt.original_description,
                "created_at": rpt.created_at.isoformat(),
                "provenance_status": rpt.provenance_status,
                "source_name": "Community Report Portal",
            },
        })

    return {
        "type": "FeatureCollection",
        "features": features,
        "meta": {
            "total_features": len(features),
            "region_id": region_id,
            "privacy_note": "Citizen contact details are never returned by public GIS endpoints.",
        },
    }


@router.get("/sdg6")
def sdg6_monitoring(db: Session = Depends(get_db)):
    """Maps real stored platform records to SDG 6 targets. Explicitly distinguishes activity metrics from official SDG attainment."""
    total_reports = db.query(func.count(Report.id)).scalar() or 0
    resolved_reports = db.query(func.count(Report.id)).filter(Report.status == "resolved").scalar() or 0
    anon_reports = db.query(func.count(Report.id)).filter(Report.is_anonymous == True).scalar() or 0
    wq_total = db.query(func.count(WaterQualityMeasurement.id)).scalar() or 0
    gw_total = db.query(func.count(GroundwaterObservation.id)).scalar() or 0
    wb_total = db.query(func.count(WaterBody.id)).scalar() or 0
    drinking_reports = db.query(func.count(Report.id)).filter(Report.category == "drinking_supply").scalar() or 0
    sanitation_reports = db.query(func.count(Report.id)).filter(Report.category == "sewage").scalar() or 0
    quality_reports = db.query(func.count(Report.id)).filter(Report.category == "pollution").scalar() or 0
    scarcity_reports = db.query(func.count(Report.id)).filter(Report.category.in_(["scarcity", "leakage"])).scalar() or 0

    targets = [
        {"target": "6.1", "title_en": "Safe & affordable drinking water", "title_ta": "பாதுகாப்பான குடிநீர் அணுகல்", "indicator_en": "Drinking-water issue reports tracked", "indicator_ta": "கண்காணிக்கப்பட்ட குடிநீர் புகார்கள்", "platform_value": drinking_reports, "unit": "reports", "status": "platform_activity_only"},
        {"target": "6.2", "title_en": "Adequate sanitation & hygiene", "title_ta": "சுகாதாரம் மற்றும் கழிவுநீர் மேலாண்மை", "indicator_en": "Sewage/wastewater reports tracked", "indicator_ta": "கழிவுநீர் தொடர்பான புகார்கள்", "platform_value": sanitation_reports, "unit": "reports", "status": "platform_activity_only"},
        {"target": "6.3", "title_en": "Water quality & wastewater reduction", "title_ta": "நீர் தரம் மற்றும் மாசுக் கட்டுப்பாடு", "indicator_en": "Water-quality records & pollution reports", "indicator_ta": "நீர் தரப் பதிவுகள் மற்றும் மாசுப் புகார்கள்", "platform_value": wq_total + quality_reports, "unit": "records", "status": "platform_activity_only"},
        {"target": "6.4", "title_en": "Water-use efficiency & scarcity", "title_ta": "நீர் பயன்பாட்டுத் திறன் மற்றும் பற்றாக்குறை", "indicator_en": "Scarcity/leakage reports & twin scenarios", "indicator_ta": "பற்றாக்குறை/கசிவுப் புகார்கள் மற்றும் மாதிரிகள்", "platform_value": scarcity_reports, "unit": "reports", "status": "platform_activity_only"},
        {"target": "6.5", "title_en": "Integrated water resources management", "title_ta": "ஒருங்கிணைந்த நீர்வள மேலாண்மை", "indicator_en": "Groundwater observations in AQUIFER-X", "indicator_ta": "AQUIFER-X நிலத்தடி நீர் பதிவுகள்", "platform_value": gw_total, "unit": "observations", "status": "platform_activity_only"},
        {"target": "6.6", "title_en": "Water-related ecosystems", "title_ta": "நீர் சார்ந்த சுற்றுச்சூழல் அமைப்புகள்", "indicator_en": "Mapped reservoirs & lakes", "indicator_ta": "வரைபடமாக்கப்பட்ட ஏரிகள்/நீர்த்தேக்கங்கள்", "platform_value": wb_total, "unit": "water bodies", "status": "platform_activity_only"},
        {"target": "6.a", "title_en": "Cooperation & capacity-building", "title_ta": "ஒத்துழைப்பு மற்றும் திறன் மேம்பாடு", "indicator_en": "Open data sources & CSV/GeoJSON readiness", "indicator_ta": "திறந்த தரவு மூலங்கள் மற்றும் இறக்குமதி வசதி", "platform_value": db.query(func.count(DataSource.id)).scalar() or 0, "unit": "sources", "status": "platform_activity_only"},
        {"target": "6.b", "title_en": "Local community participation", "title_ta": "உள்ளூர் சமூகப் பங்கேற்பு", "indicator_en": "Total & anonymous citizen reports", "indicator_ta": "மொத்த மற்றும் அடையாளமற்ற குடிமக்கள் புகார்கள்", "platform_value": total_reports, "unit": f"reports ({anon_reports} anonymous, {resolved_reports} resolved)", "status": "platform_activity_only"},
    ]

    return {
        "disclaimer_en": "Platform activity indicators are calculated strictly from stored JALSETU AI records. They must NOT be presented as official UN/government SDG 6 target achievement measurements.",
        "disclaimer_ta": "இங்கு காட்டப்படும் குறியீடுகள் JALSETU AI-இல் சேமிக்கப்பட்ட பதிவுகளிலிருந்து மட்டுமே கணக்கிடப்படுகின்றன. இவற்றை ஐ.நா./அரசின் அதிகாரப்பூர்வ SDG 6 இலக்கு சாதனை அளவீடுகளாகக் கருதக் கூடாது.",
        "targets": targets,
    }


@router.get("/region-summary/{region_id}")
def public_region_summary(region_id: int, db: Session = Depends(get_db)):
    region = db.get(Region, region_id)
    if not region:
        return {"error": "Region not found"}
    wbs = db.query(WaterBody).filter(WaterBody.region_id == region_id).all()
    gw_obs = db.query(GroundwaterObservation).filter(GroundwaterObservation.region_id == region_id).all()
    twin = db.query(DigitalTwinModel).filter(DigitalTwinModel.region_id == region_id).first()
    open_rpts = db.query(func.count(Report.id)).filter(
        Report.region_id == region_id,
        Report.status.notin_(["resolved", "rejected"]),
    ).scalar() or 0
    gw_analysis = analyze_groundwater_trends(gw_obs)
    security = compute_community_water_security(
        region=region,
        twin_model=twin,
        water_bodies=wbs,
        gw_analysis=gw_analysis,
        open_report_count=open_rpts,
    )
    return {
        "region": {
            "id": region.id,
            "name_en": region.name_en,
            "name_ta": region.name_ta,
            "normal_rainfall_mm": region.normal_rainfall_mm,
            "provenance_status": region.provenance_status,
        },
        "water_security": security,
        "groundwater_summary": {
            "observation_count": gw_analysis["observation_count"],
            "slope_m_per_year": gw_analysis["slope_m_per_year"],
            "trend_direction": gw_analysis["trend_direction"],
            "latest_avg_depth_m": gw_analysis.get("latest_avg_depth_m"),
        },
    }

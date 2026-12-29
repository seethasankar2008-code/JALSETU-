from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import (
    AuditLog,
    DigitalTwinModel,
    GisLocation,
    GroundwaterObservation,
    Region,
    Report,
    SimulationResult,
    SimulationScenario,
    User,
    WaterBody,
    WaterQualityMeasurement,
)
from ..schemas import GroundwaterCreate, SimulationRequest, WaterQualityCreate
from ..security import get_optional_user, require_roles
from ..services.geojson_import import parse_geojson_points, parse_groundwater_csv
from ..services.hydrology import simulate_scenario
from ..services.intelligence import (
    BIS_THRESHOLDS,
    analyze_groundwater_trends,
    check_water_quality_exceedances,
    compute_community_water_security,
)

router = APIRouter(prefix="/api/intelligence", tags=["Digital Twin & Smart Intelligence"])


@router.get("/digital-twin/{region_id}")
def get_digital_twin(region_id: int, db: Session = Depends(get_db)):
    region = db.get(Region, region_id)
    twin = db.query(DigitalTwinModel).filter(DigitalTwinModel.region_id == region_id).first()
    if not region or not twin:
        raise HTTPException(status_code=404, detail="Digital twin model not found for this region.")

    wbs = db.query(WaterBody).filter(WaterBody.region_id == region_id).all()
    gw_obs = db.query(GroundwaterObservation).filter(GroundwaterObservation.region_id == region_id).all()
    gw_analysis = analyze_groundwater_trends(gw_obs)
    open_rpts = db.query(func.count(Report.id)).filter(
        Report.region_id == region_id,
        Report.status.notin_(["resolved", "rejected"]),
    ).scalar() or 0
    wq_count = db.query(func.count(WaterQualityMeasurement.id)).filter(WaterQualityMeasurement.region_id == region_id).scalar() or 0

    baseline_sim = simulate_scenario(twin, {"horizon_months": 12})
    security = compute_community_water_security(
        region=region, twin_model=twin, water_bodies=wbs, gw_analysis=gw_analysis, open_report_count=open_rpts
    )
    saved_scenarios = (
        db.query(SimulationScenario)
        .filter(SimulationScenario.region_id == region_id)
        .order_by(SimulationScenario.created_at.desc())
        .limit(10)
        .all()
    )

    return {
        "region": {
            "id": region.id,
            "code": region.code,
            "name_en": region.name_en,
            "name_ta": region.name_ta,
            "district": region.district,
            "area_sqkm": region.area_sqkm,
            "population_est": region.population_est,
            "normal_rainfall_mm": region.normal_rainfall_mm,
            "aquifer_type_en": region.aquifer_type_en,
            "aquifer_type_ta": region.aquifer_type_ta,
            "provenance_status": region.provenance_status,
            "provenance_source": region.provenance_source,
        },
        "model": {
            "id": twin.id,
            "model_name": twin.model_name,
            "model_version": twin.model_version,
            "baseline_storage_mcm": twin.baseline_storage_mcm,
            "max_storage_mcm": twin.max_storage_mcm,
            "baseline_rainfall_mm_yr": twin.baseline_rainfall_mm_yr,
            "catchment_area_sqkm": twin.catchment_area_sqkm,
            "runoff_coeff": twin.runoff_coeff,
            "recharge_coeff": twin.recharge_coeff,
            "evap_loss_rate_monthly": twin.evap_loss_rate_monthly,
            "baseline_demand_mcm_mo": twin.baseline_demand_mcm_mo,
            "gw_extraction_mcm_mo": twin.gw_extraction_mcm_mo,
            "baseline_gw_depth_m": twin.baseline_gw_depth_m,
            "specific_yield": twin.specific_yield,
            "assumptions": twin.assumptions_json,
            "sync_status": "not_live_synced",
            "sync_note": "Computational software-only water-balance model using stored reference and demonstration inputs (no live sensor sync).",
        },
        "water_bodies": [
            {
                "id": wb.id,
                "code": wb.code,
                "name_en": wb.name_en,
                "name_ta": wb.name_ta,
                "body_type": wb.body_type,
                "full_capacity_mcft": wb.full_capacity_mcft,
                "current_storage_mcft": wb.current_storage_mcft,
                "fill_pct": round(wb.current_storage_mcft / wb.full_capacity_mcft * 100.0, 1) if wb.full_capacity_mcft and wb.current_storage_mcft is not None else None,
                "surface_area_sqkm": wb.surface_area_sqkm,
                "capacity_provenance": wb.capacity_provenance,
                "storage_status": wb.storage_status,
                "source_name": wb.source_name,
            }
            for wb in wbs
        ],
        "water_security": security,
        "groundwater_summary": {
            "observation_count": gw_analysis["observation_count"],
            "station_count": gw_analysis.get("station_count", 0),
            "slope_m_per_year": gw_analysis["slope_m_per_year"],
            "trend_direction": gw_analysis["trend_direction"],
            "latest_avg_depth_m": gw_analysis.get("latest_avg_depth_m"),
        },
        "water_quality_records_count": wq_count,
        "open_reports_count": open_rpts,
        "baseline_projection": baseline_sim,
        "saved_scenarios": [
            {
                "id": sc.id,
                "scenario_name": sc.scenario_name,
                "scenario_preset": sc.scenario_preset,
                "horizon_months": sc.horizon_months,
                "parameters": sc.parameters_json,
                "risk_level": sc.results.risk_level if sc.results else "unknown",
                "summary": sc.results.summary_json if sc.results else None,
                "provenance_status": sc.provenance_status,
                "created_at": sc.created_at.isoformat(),
            }
            for sc in saved_scenarios
        ],
    }


@router.post("/simulate")
def run_simulation(
    payload: SimulationRequest,
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
):
    twin = db.query(DigitalTwinModel).filter(DigitalTwinModel.region_id == payload.region_id).first()
    if not twin:
        raise HTTPException(status_code=404, detail="Digital twin model not found for this region.")

    params = payload.model_dump()
    result = simulate_scenario(twin, params)

    saved_id = None
    if payload.save:
        sc = SimulationScenario(
            region_id=payload.region_id,
            twin_model_id=twin.id,
            created_by_user_id=current_user.id if current_user else None,
            scenario_name=payload.scenario_name.strip(),
            scenario_preset=payload.scenario_preset,
            parameters_json={k: v for k, v in params.items() if k not in {"save", "scenario_name"}},
            horizon_months=payload.horizon_months,
            provenance_status="simulated",
        )
        db.add(sc)
        db.flush()
        db.add(SimulationResult(
            scenario_id=sc.id,
            summary_json=result["scenario_summary"],
            timeseries_json=result["timeseries"],
            interventions_json=result["interventions"],
            risk_level=result["risk_level"],
        ))
        db.commit()
        saved_id = sc.id

    result["saved_scenario_id"] = saved_id
    return result


@router.get("/groundwater")
def get_groundwater_intelligence(region_id: int | None = Query(default=None), db: Session = Depends(get_db)):
    q = db.query(GroundwaterObservation)
    if region_id:
        q = q.filter(GroundwaterObservation.region_id == region_id)
    obs = q.order_by(GroundwaterObservation.observed_date.asc()).all()
    analysis = analyze_groundwater_trends(obs)
    analysis["recent_records"] = [
        {
            "id": o.id,
            "region_id": o.region_id,
            "station_code": o.station_code,
            "station_name": o.station_name,
            "lat": o.lat,
            "lng": o.lng,
            "observed_date": o.observed_date.isoformat(),
            "depth_to_water_m_bgl": o.depth_to_water_m_bgl,
            "rainfall_mm": o.rainfall_mm,
            "aquifer_zone": o.aquifer_zone,
            "provenance_status": o.provenance_status,
            "verification_status": o.verification_status,
            "source_name": o.source_name,
            "notes": o.notes,
        }
        for o in sorted(obs, key=lambda x: x.observed_date, reverse=True)[:40]
    ]
    return analysis


@router.post("/groundwater", status_code=status.HTTP_201_CREATED)
def add_groundwater_observation(
    payload: GroundwaterCreate,
    user: User = Depends(require_roles("officer", "authority", "admin")),
    db: Session = Depends(get_db),
):
    obs_dt = payload.observed_date
    if obs_dt.tzinfo is None:
        obs_dt = obs_dt.replace(tzinfo=timezone.utc)
    row = GroundwaterObservation(
        region_id=payload.region_id,
        station_code=payload.station_code.strip(),
        station_name=payload.station_name.strip(),
        lat=payload.lat,
        lng=payload.lng,
        observed_date=obs_dt,
        depth_to_water_m_bgl=payload.depth_to_water_m_bgl,
        rainfall_mm=payload.rainfall_mm,
        aquifer_zone=payload.aquifer_zone,
        provenance_status=payload.provenance_status,
        verification_status="verified" if payload.provenance_status == "manually_verified" else "pending_review",
        source_name=payload.source_name,
        notes=payload.notes,
    )
    db.add(row)
    db.flush()
    db.add(AuditLog(
        actor_user_id=user.id,
        actor_email=user.email,
        action="groundwater_observation_added",
        entity_type="groundwater_observation",
        entity_id=str(row.id),
        details_json={"station_code": row.station_code, "depth_m": row.depth_to_water_m_bgl},
    ))
    db.commit()
    db.refresh(row)
    return {"id": row.id, "station_code": row.station_code, "provenance_status": row.provenance_status}


@router.get("/water-quality")
def list_water_quality(region_id: int | None = Query(default=None), db: Session = Depends(get_db)):
    q = db.query(WaterQualityMeasurement)
    if region_id:
        q = q.filter(WaterQualityMeasurement.region_id == region_id)
    rows = q.order_by(WaterQualityMeasurement.observed_at.desc()).all()
    return {
        "thresholds_reference": BIS_THRESHOLDS,
        "records": [
            {
                "id": r.id,
                "region_id": r.region_id,
                "report_id": r.report_id,
                "station_name": r.station_name,
                "lat": r.lat,
                "lng": r.lng,
                "observed_at": r.observed_at.isoformat(),
                "ph": r.ph,
                "turbidity_ntu": r.turbidity_ntu,
                "tds_mg_l": r.tds_mg_l,
                "dissolved_oxygen_mg_l": r.dissolved_oxygen_mg_l,
                "electrical_conductivity_us_cm": r.electrical_conductivity_us_cm,
                "microbial_status": r.microbial_status,
                "lab_reference": r.lab_reference,
                "exceedances": r.exceedances_json or [],
                "provenance_status": r.provenance_status,
                "verification_status": r.verification_status,
                "source_name": r.source_name,
                "ingested_at": r.ingested_at.isoformat(),
            }
            for r in rows
        ],
    }


@router.post("/water-quality", status_code=status.HTTP_201_CREATED)
def add_water_quality(
    payload: WaterQualityCreate,
    user: User = Depends(require_roles("officer", "authority", "admin")),
    db: Session = Depends(get_db),
):
    obs_at = payload.observed_at or datetime.now(timezone.utc)
    if obs_at.tzinfo is None:
        obs_at = obs_at.replace(tzinfo=timezone.utc)
    data = payload.model_dump()
    exceedances = check_water_quality_exceedances(data)
    row = WaterQualityMeasurement(
        region_id=payload.region_id,
        report_id=payload.report_id,
        station_name=payload.station_name.strip(),
        lat=payload.lat,
        lng=payload.lng,
        observed_at=obs_at,
        ph=payload.ph,
        turbidity_ntu=payload.turbidity_ntu,
        tds_mg_l=payload.tds_mg_l,
        dissolved_oxygen_mg_l=payload.dissolved_oxygen_mg_l,
        electrical_conductivity_us_cm=payload.electrical_conductivity_us_cm,
        microbial_status=payload.microbial_status,
        lab_reference=payload.lab_reference,
        exceedances_json=exceedances,
        provenance_status=payload.provenance_status,
        verification_status="verified" if payload.provenance_status in {"manually_verified", "measured"} else "pending_review",
        source_name=payload.source_name,
        recorded_by_user_id=user.id,
    )
    db.add(row)
    db.flush()
    db.add(AuditLog(
        actor_user_id=user.id,
        actor_email=user.email,
        action="water_quality_recorded",
        entity_type="water_quality",
        entity_id=str(row.id),
        details_json={"station": row.station_name, "exceedances": len(exceedances), "report_id": row.report_id},
    ))
    db.commit()
    db.refresh(row)
    return {
        "id": row.id,
        "exceedances": exceedances,
        "provenance_status": row.provenance_status,
        "verification_status": row.verification_status,
    }


@router.get("/scarcity")
def scarcity_overview(db: Session = Depends(get_db)):
    regions = db.query(Region).all()
    out = []
    for r in regions:
        wbs = db.query(WaterBody).filter(WaterBody.region_id == r.id).all()
        gw_obs = db.query(GroundwaterObservation).filter(GroundwaterObservation.region_id == r.id).all()
        twin = db.query(DigitalTwinModel).filter(DigitalTwinModel.region_id == r.id).first()
        open_rpts = db.query(func.count(Report.id)).filter(
            Report.region_id == r.id,
            Report.status.notin_(["resolved", "rejected"]),
        ).scalar() or 0
        gw_analysis = analyze_groundwater_trends(gw_obs)
        out.append(compute_community_water_security(
            region=r, twin_model=twin, water_bodies=wbs, gw_analysis=gw_analysis, open_report_count=open_rpts
        ))
    return {"regions": out}


@router.post("/import/csv-groundwater")
async def import_groundwater_csv(
    region_id: int = Form(...),
    file: UploadFile = File(...),
    user: User = Depends(require_roles("officer", "authority", "admin")),
    db: Session = Depends(get_db),
):
    if not db.get(Region, region_id):
        raise HTTPException(status_code=404, detail="Region not found.")
    raw = await file.read()
    try:
        content = raw.decode("utf-8-sig")
    except Exception as exc:
        raise HTTPException(status_code=400, detail="File must be UTF-8 encoded CSV.") from exc
    rows, errors = parse_groundwater_csv(content)
    imported = 0
    for item in rows:
        db.add(GroundwaterObservation(
            region_id=region_id,
            provenance_status="imported",
            verification_status="pending_review",
            **item,
        ))
        imported += 1
    db.add(AuditLog(
        actor_user_id=user.id,
        actor_email=user.email,
        action="groundwater_csv_imported",
        entity_type="dataset_import",
        entity_id=file.filename or "upload.csv",
        details_json={"imported": imported, "errors": len(errors)},
    ))
    db.commit()
    return {"imported_count": imported, "error_count": len(errors), "errors": errors[:20]}


@router.post("/import/geojson")
async def import_geojson(
    region_id: int = Form(...),
    file: UploadFile = File(...),
    user: User = Depends(require_roles("officer", "authority", "admin")),
    db: Session = Depends(get_db),
):
    if not db.get(Region, region_id):
        raise HTTPException(status_code=404, detail="Region not found.")
    raw = await file.read()
    try:
        content = raw.decode("utf-8-sig")
    except Exception as exc:
        raise HTTPException(status_code=400, detail="File must be UTF-8 encoded GeoJSON.") from exc
    rows, errors = parse_geojson_points(content)
    imported = 0
    for item in rows:
        db.add(GisLocation(
            region_id=region_id,
            provenance_status="imported",
            **item,
        ))
        imported += 1
    db.add(AuditLog(
        actor_user_id=user.id,
        actor_email=user.email,
        action="geojson_imported",
        entity_type="dataset_import",
        entity_id=file.filename or "upload.geojson",
        details_json={"imported": imported, "errors": len(errors)},
    ))
    db.commit()
    return {"imported_count": imported, "error_count": len(errors), "errors": errors[:20]}

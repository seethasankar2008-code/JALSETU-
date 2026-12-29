from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

import numpy as np

# BIS IS 10500:2012 Drinking Water Standard Reference Thresholds (Acceptable / Permissible limits)
BIS_THRESHOLDS = {
    "ph": {"min": 6.5, "max": 8.5, "unit": "pH"},
    "turbidity_ntu": {"max": 5.0, "acceptable": 1.0, "unit": "NTU"},
    "tds_mg_l": {"max": 2000.0, "acceptable": 500.0, "unit": "mg/L"},
    "dissolved_oxygen_mg_l": {"min": 5.0, "unit": "mg/L"},
    "electrical_conductivity_us_cm": {"max": 2250.0, "acceptable": 750.0, "unit": "µS/cm"},
}


def check_water_quality_exceedances(record: dict[str, Any]) -> list[dict[str, Any]]:
    exceedances: list[dict[str, Any]] = []
    ph = record.get("ph")
    if ph is not None and (ph < 6.5 or ph > 8.5):
        exceedances.append({"param": "ph", "value": ph, "limit": "6.5–8.5", "standard": "BIS IS 10500"})

    turb = record.get("turbidity_ntu")
    if turb is not None and turb > 5.0:
        exceedances.append({"param": "turbidity_ntu", "value": turb, "limit": "≤ 5 NTU (acceptable 1 NTU)", "standard": "BIS IS 10500"})

    tds = record.get("tds_mg_l")
    if tds is not None and tds > 2000.0:
        exceedances.append({"param": "tds_mg_l", "value": tds, "limit": "≤ 2000 mg/L (acceptable 500)", "standard": "BIS IS 10500"})
    elif tds is not None and tds > 500.0:
        exceedances.append({"param": "tds_mg_l", "value": tds, "limit": "Acceptable 500 mg/L (max 2000)", "severity": "watch", "standard": "BIS IS 10500"})

    do_val = record.get("dissolved_oxygen_mg_l")
    if do_val is not None and do_val < 5.0:
        exceedances.append({"param": "dissolved_oxygen_mg_l", "value": do_val, "limit": "≥ 5.0 mg/L (surface health ref)", "standard": "CPCB Class B"})

    ec = record.get("electrical_conductivity_us_cm")
    if ec is not None and ec > 2250.0:
        exceedances.append({"param": "electrical_conductivity_us_cm", "value": ec, "limit": "≤ 2250 µS/cm", "standard": "BIS/CPCB ref"})

    microbial = record.get("microbial_status")
    if microbial in {"detected_coliform", "ecoli_suspected"}:
        exceedances.append({"param": "microbial_status", "value": microbial, "limit": "Absent in 100 mL", "severity": "critical", "standard": "BIS IS 10500"})

    return exceedances


def compute_report_priority(
    *,
    category: str,
    nearby_report_count: int = 0,
    age_hours: float = 0.0,
    has_photo: bool = False,
    cv_indicator_count: int = 0,
    region_scarcity_risk: str = "moderate",
    has_lab_exceedance: bool = False,
) -> tuple[float, str, list[dict[str, Any]]]:
    """
    Transparent, RULE-BASED explainable risk prioritization (0..100).
    Explicitly labeled as rule-based scoring — NOT machine learning.
    Supports human triage; never closes complaints automatically.
    """
    score = 0.0
    factors: list[dict[str, Any]] = []

    cat_weights = {
        "pollution": (28, "Pollution carries potential public-health & ecosystem risk."),
        "sewage": (28, "Sewage/wastewater poses direct biological contamination risk."),
        "drinking_supply": (26, "Drinking-water disruption affects essential daily access."),
        "scarcity": (22, "Water scarcity impacts household & livelihood security."),
        "groundwater": (18, "Groundwater stress requires sustained aquifer monitoring."),
        "damaged_infra": (20, "Damaged infrastructure risks loss and contamination."),
        "leakage": (14, "Leakage causes avoidable treated-water loss."),
        "other": (10, "General water concern requires triage review."),
    }
    cw, c_reason = cat_weights.get(category, (12, "Standard category weight."))
    score += cw
    factors.append({"factor": "category_severity", "points": cw, "reason_en": c_reason})

    if nearby_report_count > 0:
        cluster_pts = min(20, nearby_report_count * 5)
        score += cluster_pts
        factors.append({
            "factor": "cluster_frequency",
            "points": cluster_pts,
            "reason_en": f"{nearby_report_count} related report(s) within ~2 km radius.",
        })

    if age_hours >= 24:
        age_pts = min(15, round((age_hours / 24.0) * 3, 1))
        score += age_pts
        factors.append({
            "factor": "unresolved_duration",
            "points": age_pts,
            "reason_en": f"Unresolved for {age_hours:.0f} hour(s).",
        })

    if has_photo:
        ev_pts = 8 + min(10, cv_indicator_count * 4)
        score += ev_pts
        factors.append({
            "factor": "visual_evidence",
            "points": ev_pts,
            "reason_en": f"Photograph attached ({cv_indicator_count} OpenCV visual indicator(s) screened).",
        })

    vuln_map = {"low": 2, "moderate": 6, "high": 12, "critical": 16}
    v_pts = vuln_map.get(region_scarcity_risk, 6)
    score += v_pts
    factors.append({
        "factor": "regional_vulnerability",
        "points": v_pts,
        "reason_en": f"Region baseline scarcity risk assessed as '{region_scarcity_risk}'.",
    })

    if has_lab_exceedance:
        score += 18
        factors.append({
            "factor": "lab_exceedance",
            "points": 18,
            "reason_en": "Linked laboratory measurement exceeds BIS IS 10500 threshold.",
        })

    score = min(100.0, round(score, 1))
    if score >= 75:
        level = "critical"
    elif score >= 55:
        level = "high"
    elif score >= 35:
        level = "moderate"
    else:
        level = "low"

    return score, level, factors


def analyze_groundwater_trends(observations: list[Any]) -> dict[str, Any]:
    """
    AQUIFER-X: Real ordinary-least-squares (OLS) linear regression on groundwater
    depth-to-water (m bgl) observations. Positive slope = water table deepening (depletion).
    """
    if not observations:
        return {
            "status": "unavailable",
            "observation_count": 0,
            "slope_m_per_year": None,
            "trend_direction": "insufficient_data",
            "stations": [],
            "monthly_average": [],
            "method": "Ordinary Least Squares (OLS) linear trend",
        }

    # Sort chronologically
    obs_sorted = sorted(observations, key=lambda o: o.observed_date)
    t0 = obs_sorted[0].observed_date
    x_years = np.array([(o.observed_date - t0).total_seconds() / (365.25 * 86400.0) for o in obs_sorted], dtype=float)
    y_depth = np.array([o.depth_to_water_m_bgl for o in obs_sorted], dtype=float)

    if len(obs_sorted) >= 2 and np.ptp(x_years) > 0.05:
        slope, intercept = np.polyfit(x_years, y_depth, 1)
        slope_m_yr = round(float(slope), 3)
        y_pred = slope * x_years + intercept
        ss_res = float(np.sum((y_depth - y_pred) ** 2))
        ss_tot = float(np.sum((y_depth - np.mean(y_depth)) ** 2))
        r_squared = round(1.0 - (ss_res / ss_tot), 3) if ss_tot > 0 else 0.0
    else:
        slope_m_yr = 0.0
        r_squared = None

    if slope_m_yr > 0.25:
        trend_direction = "depleting"
    elif slope_m_yr < -0.20:
        trend_direction = "recovering"
    else:
        trend_direction = "stable"

    # Group by station
    by_station: dict[str, list[Any]] = {}
    for o in obs_sorted:
        by_station.setdefault(o.station_code, []).append(o)

    stations = []
    for code, items in by_station.items():
        latest = items[-1]
        earliest = items[0]
        sx = np.array([(i.observed_date - earliest.observed_date).total_seconds() / (365.25 * 86400.0) for i in items], dtype=float)
        sy = np.array([i.depth_to_water_m_bgl for i in items], dtype=float)
        st_slope = round(float(np.polyfit(sx, sy, 1)[0]), 3) if len(items) >= 2 and np.ptp(sx) > 0.05 else None
        st_risk = "critical" if latest.depth_to_water_m_bgl >= 18 else "high" if latest.depth_to_water_m_bgl >= 12 else "moderate" if latest.depth_to_water_m_bgl >= 7 else "low"
        stations.append({
            "station_code": code,
            "station_name": latest.station_name,
            "lat": latest.lat,
            "lng": latest.lng,
            "aquifer_zone": latest.aquifer_zone,
            "latest_depth_m": round(latest.depth_to_water_m_bgl, 2),
            "latest_date": latest.observed_date.isoformat(),
            "observation_count": len(items),
            "slope_m_per_year": st_slope,
            "risk_level": st_risk,
            "provenance_status": latest.provenance_status,
            "source_name": latest.source_name,
        })

    # Group by YYYY-MM for chart series
    by_month: dict[str, dict[str, list[float]]] = {}
    for o in obs_sorted:
        ym = o.observed_date.strftime("%Y-%m")
        entry = by_month.setdefault(ym, {"depths": [], "rain": []})
        entry["depths"].append(o.depth_to_water_m_bgl)
        if o.rainfall_mm is not None:
            entry["rain"].append(o.rainfall_mm)

    monthly_series = [
        {
            "period": ym,
            "avg_depth_m_bgl": round(float(np.mean(vals["depths"])), 2),
            "avg_rainfall_mm": round(float(np.mean(vals["rain"])), 1) if vals["rain"] else None,
            "samples": len(vals["depths"]),
        }
        for ym, vals in sorted(by_month.items())
    ]

    return {
        "status": "computed",
        "method": "Ordinary Least Squares (OLS) linear trend on stored observations (statistical analysis, not ML)",
        "observation_count": len(obs_sorted),
        "station_count": len(stations),
        "latest_avg_depth_m": round(float(np.mean([s["latest_depth_m"] for s in stations])), 2),
        "slope_m_per_year": slope_m_yr,
        "r_squared": r_squared,
        "trend_direction": trend_direction,
        "provenance_mix": sorted(list({o.provenance_status for o in obs_sorted})),
        "stations": stations,
        "monthly_average": monthly_series,
    }


def compute_community_water_security(
    *,
    region: Any,
    twin_model: Any,
    water_bodies: list[Any],
    gw_analysis: dict[str, Any],
    open_report_count: int,
) -> dict[str, Any]:
    """
    JALSETU Community Water Security: transparent water-budget & scarcity assessment
    derived strictly from stored region/reservoir/twin/observation records.
    """
    pop = region.population_est or 250000
    # India CPHEEO urban/peri-urban benchmark: 135 LPCD (litres per capita per day)
    domestic_demand_lpcd = 135.0
    annual_domestic_demand_mcm = (pop * domestic_demand_lpcd * 365.0) / 1e9

    total_cap_mcft = sum(wb.full_capacity_mcft or 0.0 for wb in water_bodies)
    total_curr_mcft = sum(wb.current_storage_mcft or 0.0 for wb in water_bodies)
    # 1 mcft = 0.0283168 MCM
    total_cap_mcm = total_cap_mcft * 0.0283168
    total_curr_mcm = total_curr_mcft * 0.0283168
    storage_pct = (total_curr_mcm / total_cap_mcm * 100.0) if total_cap_mcm > 0 else 0.0

    twin_annual_demand = twin_model.baseline_demand_mcm_mo * 12.0 if twin_model else annual_domestic_demand_mcm
    storage_months_cover = (total_curr_mcm / (twin_annual_demand / 12.0)) if twin_annual_demand > 0 else 0.0

    # Composite transparent index (0..100, higher = greater scarcity risk)
    storage_risk = max(0.0, min(40.0, (1.0 - storage_pct / 100.0) * 40.0))
    gw_slope = gw_analysis.get("slope_m_per_year") or 0.0
    gw_risk = max(0.0, min(30.0, 10.0 + gw_slope * 18.0))
    report_pressure = min(20.0, open_report_count * 2.5)
    cover_risk = 10.0 if storage_months_cover < 4 else (5.0 if storage_months_cover < 7 else 0.0)
    scarcity_score = round(min(100.0, storage_risk + gw_risk + report_pressure + cover_risk), 1)

    if scarcity_score >= 72:
        level = "critical"
    elif scarcity_score >= 52:
        level = "high"
    elif scarcity_score >= 30:
        level = "moderate"
    else:
        level = "low"

    return {
        "region_id": region.id,
        "region_name_en": region.name_en,
        "region_name_ta": region.name_ta,
        "population_est": pop,
        "benchmark_lpcd": domestic_demand_lpcd,
        "annual_domestic_demand_mcm": round(annual_domestic_demand_mcm, 2),
        "reservoir_capacity_mcft": round(total_cap_mcft, 1),
        "reservoir_capacity_mcm": round(total_cap_mcm, 2),
        "current_storage_mcft": round(total_curr_mcft, 1),
        "current_storage_mcm": round(total_curr_mcm, 2),
        "storage_fill_pct": round(storage_pct, 1),
        "storage_months_cover": round(storage_months_cover, 1),
        "scarcity_index_0_100": scarcity_score,
        "scarcity_risk_level": level,
        "open_citizen_reports": open_report_count,
        "score_breakdown": [
            {"component": "reservoir_storage_deficit", "points": round(storage_risk, 1), "max": 40},
            {"component": "groundwater_depletion_slope", "points": round(gw_risk, 1), "max": 30},
            {"component": "community_report_pressure", "points": round(report_pressure, 1), "max": 20},
            {"component": "seasonal_cover_buffer", "points": round(cover_risk, 1), "max": 10},
        ],
        "method_note": "Rule-based composite water-budget index using stored reference capacities and demonstration observations (not an ML prediction).",
        "computed_at": datetime.now(timezone.utc).isoformat(),
    }

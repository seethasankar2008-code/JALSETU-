from __future__ import annotations

from typing import Any

# Representative seasonal monthly fraction of annual rainfall for North Coastal Tamil Nadu
# (IMD pattern: heavy NE monsoon Oct-Dec, moderate SW monsoon Jun-Sep, dry Jan-May)
_TN_MONTHLY_RAIN_FRAC = [
    0.025,  # Jan
    0.012,  # Feb
    0.015,  # Mar
    0.025,  # Apr
    0.048,  # May
    0.055,  # Jun
    0.085,  # Jul
    0.105,  # Aug
    0.100,  # Sep
    0.200,  # Oct (NE monsoon)
    0.220,  # Nov (NE monsoon peak)
    0.110,  # Dec
]
_MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


def _classify_scarcity(supply_demand_ratio: float, storage_pct: float) -> str:
    if supply_demand_ratio < 0.72 or storage_pct < 20.0:
        return "critical"
    if supply_demand_ratio < 0.90 or storage_pct < 38.0:
        return "high"
    if supply_demand_ratio < 1.08 or storage_pct < 60.0:
        return "moderate"
    return "low"


def _run_balance(
    *,
    baseline_storage_mcm: float,
    max_storage_mcm: float,
    baseline_rainfall_mm_yr: float,
    catchment_area_sqkm: float,
    runoff_coeff: float,
    recharge_coeff: float,
    evap_loss_rate_monthly: float,
    baseline_demand_mcm_mo: float,
    gw_extraction_mcm_mo: float,
    baseline_gw_depth_m: float,
    specific_yield: float,
    horizon_months: int,
    rainfall_change_pct: float = 0.0,
    demand_change_pct: float = 0.0,
    gw_extraction_change_pct: float = 0.0,
    recharge_intervention_pct: float = 0.0,
    lake_restoration_pct: float = 0.0,
    conservation_savings_pct: float = 0.0,
    population_growth_pct: float = 0.0,
    start_month_index: int = 0,
) -> dict[str, Any]:
    """
    Transparent monthly lumped water-balance model:
      Surface Storage S(t+1) = clamp(S(t) + RunoffInflow(t) - Evaporation(t) - SurfaceWithdrawal(t), 0, MaxCap)
      RunoffInflow(t) [MCM] = Rainfall(t)[mm] * CatchmentArea[km²] * 0.001 * effective_runoff_coeff
      Recharge(t)     [MCM] = Rainfall(t)[mm] * CatchmentArea[km²] * 0.001 * effective_recharge_coeff
      GW Balance Δh(t)[m]   = (NetGWExtraction(t) - Recharge(t)) / (CatchmentArea[km²] * specific_yield)
    Note: positive Δh means deeper water table (depletion); negative Δh means rising water table (recovery).
    """
    effective_max_storage = max_storage_mcm * (1.0 + lake_restoration_pct / 100.0 * 0.45)
    eff_runoff = min(0.55, runoff_coeff * (1.0 + lake_restoration_pct / 100.0 * 0.18))
    eff_recharge = min(0.45, recharge_coeff * (1.0 + recharge_intervention_pct / 100.0 * 0.55))

    # Apply population + demand + conservation multipliers cleanly
    annual_demand_mult = (1.0 + demand_change_pct / 100.0) * (1.0 - conservation_savings_pct / 100.0)
    gw_mult = (1.0 + gw_extraction_change_pct / 100.0) * (1.0 - conservation_savings_pct / 100.0 * 0.6)

    storage = min(baseline_storage_mcm, effective_max_storage)
    gw_depth = baseline_gw_depth_m

    rows: list[dict[str, Any]] = []
    deficit_months = 0
    total_demand = 0.0
    total_supplied = 0.0
    total_rain = 0.0
    total_recharge = 0.0

    for m in range(horizon_months):
        cal_idx = (start_month_index + m) % 12
        year_offset = (start_month_index + m) // 12
        month_rain_mm = baseline_rainfall_mm_yr * _TN_MONTHLY_RAIN_FRAC[cal_idx] * (1.0 + rainfall_change_pct / 100.0)
        month_rain_mm = max(0.0, month_rain_mm)

        # Compound linear population growth across horizon
        pop_factor = 1.0 + (population_growth_pct / 100.0) * ((m + 1) / max(12.0, float(horizon_months)))
        demand_mcm = baseline_demand_mcm_mo * annual_demand_mult * pop_factor
        gw_extract_mcm = gw_extraction_mcm_mo * gw_mult * pop_factor

        # 1 mm over 1 km² = 0.001 MCM
        gross_rain_mcm = month_rain_mm * catchment_area_sqkm * 0.001
        inflow_mcm = gross_rain_mcm * eff_runoff
        recharge_mcm = gross_rain_mcm * eff_recharge
        evap_mcm = storage * evap_loss_rate_monthly

        # Available surface supply before withdrawal
        avail_surface = max(0.0, storage + inflow_mcm - evap_mcm)
        # Keep minimum ecological dead-storage reserve (~8% of baseline capacity)
        dead_storage = max_storage_mcm * 0.08
        usable_surface = max(0.0, avail_surface - dead_storage)

        surface_withdrawal = min(usable_surface, max(0.0, demand_mcm - gw_extract_mcm * 0.35))
        storage = min(effective_max_storage, max(0.0, avail_surface - surface_withdrawal))
        storage_pct = (storage / effective_max_storage * 100.0) if effective_max_storage > 0 else 0.0

        gw_contribution = min(gw_extract_mcm, max(0.0, demand_mcm - surface_withdrawal))
        supplied_mcm = surface_withdrawal + gw_contribution
        deficit_mcm = max(0.0, demand_mcm - supplied_mcm)
        if deficit_mcm > 0.15:
            deficit_months += 1

        # Groundwater depth change (positive = deeper / depleted)
        denom = max(1.0, catchment_area_sqkm * specific_yield)
        delta_gw_m = (gw_extract_mcm - recharge_mcm) / denom
        gw_depth = max(1.5, min(95.0, gw_depth + delta_gw_m))

        ratio = (supplied_mcm / demand_mcm) if demand_mcm > 0 else 1.0
        total_demand += demand_mcm
        total_supplied += supplied_mcm
        total_rain += month_rain_mm
        total_recharge += recharge_mcm

        rows.append({
            "step": m + 1,
            "label": f"{_MONTH_LABELS[cal_idx]} Y{year_offset + 1}",
            "rainfall_mm": round(month_rain_mm, 1),
            "inflow_mcm": round(inflow_mcm, 2),
            "evap_mcm": round(evap_mcm, 2),
            "recharge_mcm": round(recharge_mcm, 2),
            "demand_mcm": round(demand_mcm, 2),
            "supplied_mcm": round(supplied_mcm, 2),
            "deficit_mcm": round(deficit_mcm, 2),
            "storage_mcm": round(storage, 2),
            "storage_pct": round(storage_pct, 1),
            "gw_depth_m": round(gw_depth, 2),
            "risk_level": _classify_scarcity(ratio, storage_pct),
        })

    avg_storage_pct = sum(r["storage_pct"] for r in rows) / len(rows)
    supply_demand_ratio = (total_supplied / total_demand) if total_demand > 0 else 1.0
    final_storage = rows[-1]["storage_mcm"]
    final_storage_pct = rows[-1]["storage_pct"]
    final_gw_depth = rows[-1]["gw_depth_m"]
    risk_level = _classify_scarcity(supply_demand_ratio, final_storage_pct)

    return {
        "rows": rows,
        "summary": {
            "effective_max_storage_mcm": round(effective_max_storage, 2),
            "total_rainfall_mm": round(total_rain, 1),
            "total_recharge_mcm": round(total_recharge, 2),
            "total_demand_mcm": round(total_demand, 2),
            "total_supplied_mcm": round(total_supplied, 2),
            "total_deficit_mcm": round(max(0.0, total_demand - total_supplied), 2),
            "supply_demand_ratio": round(supply_demand_ratio, 3),
            "final_storage_mcm": round(final_storage, 2),
            "final_storage_pct": round(final_storage_pct, 1),
            "avg_storage_pct": round(avg_storage_pct, 1),
            "final_gw_depth_m": round(final_gw_depth, 2),
            "gw_depth_change_m": round(final_gw_depth - baseline_gw_depth_m, 2),
            "deficit_months": deficit_months,
            "risk_level": risk_level,
        },
    }


def simulate_scenario(twin_model: Any, params: dict[str, Any]) -> dict[str, Any]:
    horizon = int(params.get("horizon_months", 12))
    base_kwargs = dict(
        baseline_storage_mcm=twin_model.baseline_storage_mcm,
        max_storage_mcm=twin_model.max_storage_mcm,
        baseline_rainfall_mm_yr=twin_model.baseline_rainfall_mm_yr,
        catchment_area_sqkm=twin_model.catchment_area_sqkm,
        runoff_coeff=twin_model.runoff_coeff,
        recharge_coeff=twin_model.recharge_coeff,
        evap_loss_rate_monthly=twin_model.evap_loss_rate_monthly,
        baseline_demand_mcm_mo=twin_model.baseline_demand_mcm_mo,
        gw_extraction_mcm_mo=twin_model.gw_extraction_mcm_mo,
        baseline_gw_depth_m=twin_model.baseline_gw_depth_m,
        specific_yield=twin_model.specific_yield,
        horizon_months=horizon,
    )

    baseline = _run_balance(**base_kwargs)
    scenario = _run_balance(
        **base_kwargs,
        rainfall_change_pct=float(params.get("rainfall_change_pct", 0.0)),
        demand_change_pct=float(params.get("demand_change_pct", 0.0)),
        gw_extraction_change_pct=float(params.get("gw_extraction_change_pct", 0.0)),
        recharge_intervention_pct=float(params.get("recharge_intervention_pct", 0.0)),
        lake_restoration_pct=float(params.get("lake_restoration_pct", 0.0)),
        conservation_savings_pct=float(params.get("conservation_savings_pct", 0.0)),
        population_growth_pct=float(params.get("population_growth_pct", 0.0)),
    )

    merged_series = []
    for b_row, s_row in zip(baseline["rows"], scenario["rows"]):
        merged_series.append({
            "step": b_row["step"],
            "label": b_row["label"],
            "baseline_storage_mcm": b_row["storage_mcm"],
            "scenario_storage_mcm": s_row["storage_mcm"],
            "baseline_storage_pct": b_row["storage_pct"],
            "scenario_storage_pct": s_row["storage_pct"],
            "baseline_gw_depth_m": b_row["gw_depth_m"],
            "scenario_gw_depth_m": s_row["gw_depth_m"],
            "baseline_demand_mcm": b_row["demand_mcm"],
            "scenario_demand_mcm": s_row["demand_mcm"],
            "scenario_supplied_mcm": s_row["supplied_mcm"],
            "scenario_deficit_mcm": s_row["deficit_mcm"],
            "scenario_rainfall_mm": s_row["rainfall_mm"],
            "scenario_recharge_mcm": s_row["recharge_mcm"],
            "risk_level": s_row["risk_level"],
        })

    bs = baseline["summary"]
    ss = scenario["summary"]
    delta = {
        "storage_change_mcm": round(ss["final_storage_mcm"] - bs["final_storage_mcm"], 2),
        "storage_change_pct_pts": round(ss["final_storage_pct"] - bs["final_storage_pct"], 1),
        "gw_depth_delta_vs_baseline_m": round(ss["final_gw_depth_m"] - bs["final_gw_depth_m"], 2),
        "deficit_change_mcm": round(ss["total_deficit_mcm"] - bs["total_deficit_mcm"], 2),
        "deficit_months_delta": ss["deficit_months"] - bs["deficit_months"],
    }

    # Explainable intervention recommendations derived strictly from simulation outputs
    interventions = []
    if ss["deficit_months"] >= 2 or ss["supply_demand_ratio"] < 0.92:
        interventions.append({
            "priority": "high",
            "title_en": "Activate urban/peri-urban demand management & leak reduction",
            "title_ta": "நகர்ப்புற/புறநகர் நீர் தேவை மேலாண்மை மற்றும் கசிவு குறைப்பைத் தொடங்குதல்",
            "rationale_en": f"Simulated supply covers {ss['supply_demand_ratio']*100:.1f}% of demand with {ss['deficit_months']} deficit month(s).",
            "rationale_ta": f"மாதிரி விநியோகம் தேவையின் {ss['supply_demand_ratio']*100:.1f}% மட்டுமே பூர்த்தி செய்கிறது ({ss['deficit_months']} பற்றாக்குறை மாதங்கள்).",
        })
    if ss["gw_depth_change_m"] > 0.6:
        interventions.append({
            "priority": "high",
            "title_en": "Expand artificial groundwater recharge shafts & rooftop RWH",
            "title_ta": "செயற்கை நிலத்தடி நீர் செறிவூட்டல் மற்றும் கூரை மழைநீர் சேகரிப்பை விரிவுபடுத்துதல்",
            "rationale_en": f"Simulated water table declines by {ss['gw_depth_change_m']:.2f} m over {horizon} months.",
            "rationale_ta": f"{horizon} மாதங்களில் நிலத்தடி நீர்மட்டம் {ss['gw_depth_change_m']:.2f} மீட்டர் குறையும் எனக் கணிக்கப்படுகிறது.",
        })
    if ss["final_storage_pct"] < 45.0:
        interventions.append({
            "priority": "moderate",
            "title_en": "Prioritize tank desilting and inlet channel restoration before NE monsoon",
            "title_ta": "வடகிழக்குப் பருவமழைக்கு முன் ஏரி தூர்வாருதல் மற்றும் வரத்துக் கால்வாய் சீரமைப்பிற்கு முன்னுரிமை",
            "rationale_en": f"End-of-horizon reservoir storage drops to {ss['final_storage_pct']:.1f}% of effective capacity.",
            "rationale_ta": f"மாதிரி கால முடிவில் நீர்த்தேக்க இருப்பு {ss['final_storage_pct']:.1f}% ஆகக் குறைகிறது.",
        })
    if not interventions:
        interventions.append({
            "priority": "low",
            "title_en": "Maintain seasonal monitoring and preventive conservation",
            "title_ta": "பருவகாலக் கண்காணிப்பு மற்றும் முன்னெச்சரிக்கை நீர் பாதுகாப்பைத் தொடர்தல்",
            "rationale_en": "Under these parameters, supply remains balanced and groundwater stays within stable range.",
            "rationale_ta": "இந்த அளவுருக்களில் நீர் விநியோகம் சமநிலையிலும் நிலத்தடி நீர்மட்டம் நிலையாகவும் உள்ளது.",
        })

    return {
        "provenance_status": "simulated",
        "model_name": twin_model.model_name,
        "model_version": twin_model.model_version,
        "baseline_summary": bs,
        "scenario_summary": ss,
        "delta": delta,
        "timeseries": merged_series,
        "interventions": interventions,
        "risk_level": ss["risk_level"],
        "assumptions": twin_model.assumptions_json,
    }

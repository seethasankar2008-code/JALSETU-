from __future__ import annotations

import csv
import io
import json
from datetime import datetime, timezone
from typing import Any


def parse_groundwater_csv(content: str) -> tuple[list[dict[str, Any]], list[str]]:
    """Parses CSV rows into validated groundwater observation dicts."""
    reader = csv.DictReader(io.StringIO(content))
    rows: list[dict[str, Any]] = []
    errors: list[str] = []
    required = {"station_code", "station_name", "lat", "lng", "observed_date", "depth_to_water_m_bgl"}
    if not reader.fieldnames or not required.issubset({h.strip() for h in reader.fieldnames}):
        return [], [f"Missing required CSV headers: {sorted(required)}"]

    for idx, raw in enumerate(reader, start=2):
        try:
            date_str = raw["observed_date"].strip()
            dt = datetime.fromisoformat(date_str.replace("Z", "+00:00"))
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            lat = float(raw["lat"])
            lng = float(raw["lng"])
            depth = float(raw["depth_to_water_m_bgl"])
            if not (-90 <= lat <= 90 and -180 <= lng <= 180 and 0 <= depth <= 500):
                raise ValueError("Out of valid numeric bounds")
            rain = float(raw["rainfall_mm"]) if raw.get("rainfall_mm") and raw["rainfall_mm"].strip() else None
            rows.append({
                "station_code": raw["station_code"].strip()[:60],
                "station_name": raw["station_name"].strip()[:180],
                "lat": lat,
                "lng": lng,
                "observed_date": dt,
                "depth_to_water_m_bgl": depth,
                "rainfall_mm": rain,
                "aquifer_zone": (raw.get("aquifer_zone") or "").strip()[:120],
                "source_name": (raw.get("source_name") or "Uploaded CSV Dataset").strip()[:240],
                "notes": (raw.get("notes") or "").strip(),
            })
        except Exception as exc:
            errors.append(f"Row {idx}: {exc}")
    return rows, errors


def parse_geojson_points(content: str) -> tuple[list[dict[str, Any]], list[str]]:
    """Parses GeoJSON FeatureCollection of Point features for GIS/groundwater import."""
    errors: list[str] = []
    rows: list[dict[str, Any]] = []
    try:
        data = json.loads(content)
    except Exception as exc:
        return [], [f"Invalid JSON: {exc}"]

    if data.get("type") != "FeatureCollection" or not isinstance(data.get("features"), list):
        return [], ["Expected a GeoJSON FeatureCollection with a 'features' array."]

    for idx, feat in enumerate(data["features"], start=1):
        try:
            geom = feat.get("geometry") or {}
            if geom.get("type") != "Point":
                errors.append(f"Feature {idx}: skipped (only Point geometry supported in quick import).")
                continue
            lng, lat = geom["coordinates"][:2]
            props = feat.get("properties") or {}
            rows.append({
                "name_en": str(props.get("name_en") or props.get("name") or f"Imported Point {idx}")[:180],
                "name_ta": str(props.get("name_ta") or props.get("name") or f"இறக்குமதி செய்யப்பட்ட புள்ளி {idx}")[:220],
                "location_type": str(props.get("location_type") or "observation_station")[:60],
                "lat": float(lat),
                "lng": float(lng),
                "risk_level": props.get("risk_level"),
                "source_name": str(props.get("source_name") or "Uploaded GeoJSON File")[:200],
                "metadata_json": props,
            })
        except Exception as exc:
            errors.append(f"Feature {idx}: {exc}")
    return rows, errors

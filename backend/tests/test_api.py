from __future__ import annotations

import io
import os
import tempfile
from pathlib import Path

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient

# Use isolated temp SQLite DB for tests
_tmp_dir = tempfile.mkdtemp(prefix="jalsetu_test_")
os.environ["DATABASE_URL"] = f"sqlite:///{Path(_tmp_dir, 'test.db').as_posix()}"
os.environ["UPLOAD_DIR"] = str(Path(_tmp_dir, "uploads"))
os.environ["SECRET_KEY"] = "test-secret-key-at-least-32-characters-long"
os.environ["TRANSLATION_PROVIDER"] = "none"

from app.main import app  # noqa: E402


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def _login(client: TestClient, email: str, password: str) -> str:
    r = client.post("/api/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, r.text
    return r.json()["access_token"]


def _make_green_turbid_png() -> bytes:
    img = np.zeros((240, 320, 3), dtype=np.uint8)
    # Greenish-brown BGR patches so OpenCV flags visible surface tint
    img[:, :180] = (45, 165, 65)   # greenish
    img[:, 180:] = (35, 95, 145)   # brownish
    # Add some sharp white-edge shapes to test Canny contour density
    for i in range(10):
        cv2.rectangle(img, (15 + i * 28, 30), (35 + i * 28, 120), (240, 240, 240), 2)
    ok, buf = cv2.imencode(".png", img)
    assert ok
    return buf.tobytes()


def test_health_and_software_only(client: TestClient):
    r = client.get("/api/health")
    assert r.status_code == 200
    body = r.json()
    assert body["software_only"] is True
    assert body["hardware_required"] is False


def test_public_overview_and_gis(client: TestClient):
    ov = client.get("/api/public/overview")
    assert ov.status_code == 200
    assert ov.json()["metrics"]["water_bodies_count"] == 4
    gis = client.get("/api/public/gis/features")
    assert gis.status_code == 200
    fc = gis.json()
    assert fc["type"] == "FeatureCollection"
    # Verify NO citizen contact PII is leaked in public GIS
    for f in fc["features"]:
        assert "contact_phone_or_email" not in f["properties"]
        assert "contact_name" not in f["properties"]


def test_digital_twin_and_simulation_changes_output(client: TestClient):
    dt = client.get("/api/intelligence/digital-twin/1")
    assert dt.status_code == 200
    assert dt.json()["model"]["sync_status"] == "not_live_synced"

    drought = client.post("/api/intelligence/simulate", json={
        "region_id": 1, "scenario_name": "Drought Test", "scenario_preset": "drought",
        "horizon_months": 12, "rainfall_change_pct": -35, "demand_change_pct": 15,
        "gw_extraction_change_pct": 20, "recharge_intervention_pct": 0, "save": False,
    })
    assert drought.status_code == 200
    d_sum = drought.json()["scenario_summary"]

    restore = client.post("/api/intelligence/simulate", json={
        "region_id": 1, "scenario_name": "Restore Test", "scenario_preset": "recharge_push",
        "horizon_months": 12, "rainfall_change_pct": 10, "demand_change_pct": -10,
        "gw_extraction_change_pct": -20, "recharge_intervention_pct": 60,
        "lake_restoration_pct": 35, "conservation_savings_pct": 20, "save": False,
    })
    assert restore.status_code == 200
    r_sum = restore.json()["scenario_summary"]

    # Output MUST respond mathematically to changed parameters
    assert r_sum["final_storage_mcm"] > d_sum["final_storage_mcm"]
    assert r_sum["final_gw_depth_m"] < d_sum["final_gw_depth_m"]
    assert drought.json()["provenance_status"] == "simulated"


def test_anonymous_report_with_tamil_opencv_tracking_and_authority_workflow(client: TestClient):
    img_bytes = _make_green_turbid_png()
    tamil_text = "எங்கள் பகுதியில் ஏரி நீர் பச்சை நிறமாக மாறி மாசடைந்துள்ளது. தயவுசெய்து ஆய்வு செய்யவும்."
    res = client.post(
        "/api/reports/submit",
        data={
            "region_id": "1",
            "category": "pollution",
            "description": tamil_text,
            "original_language": "ta",
            "lat": "13.029",
            "lng": "80.068",
            "location_label": "Chembarambakkam North Edge",
            "is_anonymous": "true",
            "input_mode": "voice",
            "voice_language": "ta-IN",
        },
        files={"photo": ("sample_water.png", img_bytes, "image/png")},
    )
    assert res.status_code == 201, res.text
    payload = res.json()
    code = payload["tracking_code"]
    token = payload["tracking_token"]
    rpt_id = payload["report"]["id"]

    # Verify original Tamil text preserved verbatim
    assert payload["report"]["original_description"] == tamil_text
    assert payload["report"]["original_language"] == "ta"

    # Verify REAL OpenCV screening executed and Gemini honestly marked unavailable
    engines = {a["engine_type"]: a for a in payload["report"]["ai_assessments"]}
    assert engines["opencv_cv_features"]["execution_status"] == "executed"
    assert engines["opencv_cv_features"]["confidence_score"] is None
    assert len(engines["opencv_cv_features"]["indicators"]) >= 1
    assert "laboratory" in engines["opencv_cv_features"]["limitations_en"].lower()
    assert engines["gemini_vision"]["execution_status"] == "unavailable"

    # Verify translation returns honest unavailable (never fabricated)
    tr = client.post(f"/api/reports/{rpt_id}/translate", json={"target_language": "en"})
    assert tr.status_code == 200
    assert tr.json()["translation"]["status"] == "unavailable"
    assert tr.json()["translation"]["translated_text"] is None

    # Verify secure tracking rejects bad token and accepts valid token
    bad = client.get("/api/reports/track", params={"tracking_code": code, "tracking_token": "WRONG-TOKEN-123"})
    assert bad.status_code == 403
    good = client.get("/api/reports/track", params={"tracking_code": code, "tracking_token": token})
    assert good.status_code == 200
    assert good.json()["tracking_code"] == code

    # Verify GIS contains saved report coordinate
    gis = client.get("/api/public/gis/features").json()
    assert any(f["properties"].get("tracking_code") == code for f in gis["features"])

    # Verify RBAC blocks anonymous access to authority endpoint
    assert client.get("/api/authority/reports").status_code == 401

    # Authority verifies, assigns, updates status
    auth_tok = _login(client, "authority@jalsetu.local", "JalsetuAuth!2026")
    headers = {"Authorization": f"Bearer {auth_tok}"}
    st = client.post(
        f"/api/authority/reports/{rpt_id}/status",
        headers=headers,
        json={"new_status": "verified", "note": "Confirmed on GIS and photo review."},
    )
    assert st.status_code == 200
    assert st.json()["status"] == "verified"

    asgn = client.post(
        f"/api/authority/reports/{rpt_id}/assign",
        headers=headers,
        json={"department_id": 1, "note": "Inspect feeder channel."},
    )
    assert asgn.status_code == 200
    assert asgn.json()["status"] == "assigned"

    # Citizen tracking sees the authority status update
    tracked = client.get("/api/reports/track", params={"tracking_code": code, "tracking_token": token}).json()
    assert tracked["status"] == "assigned"

    # Analytics computed strictly from DB
    an = client.get("/api/authority/analytics", headers=headers).json()
    assert an["computed_from"] == "database_records_only"
    assert an["totals"]["total_reports"] >= 6


def test_csv_import_and_rbac_admin(client: TestClient):
    auth_tok = _login(client, "authority@jalsetu.local", "JalsetuAuth!2026")
    csv_data = (
        "station_code,station_name,lat,lng,observed_date,depth_to_water_m_bgl,rainfall_mm,aquifer_zone\n"
        "CSV-ST-01,Test Manual Well,13.05,80.06,2026-12-01,9.4,112.0,Alluvial\n"
    )
    r = client.post(
        "/api/intelligence/import/csv-groundwater",
        headers={"Authorization": f"Bearer {auth_tok}"},
        data={"region_id": "1"},
        files={"file": ("gw.csv", io.BytesIO(csv_data.encode("utf-8")), "text/csv")},
    )
    assert r.status_code == 200
    assert r.json()["imported_count"] == 1

    # Authority cannot hit admin audit logs
    assert client.get("/api/admin/audit-logs", headers={"Authorization": f"Bearer {auth_tok}"}).status_code == 403
    admin_tok = _login(client, "admin@jalsetu.local", "JalsetuAdmin!2026")
    logs = client.get("/api/admin/audit-logs", headers={"Authorization": f"Bearer {admin_tok}"})
    assert logs.status_code == 200
    assert len(logs.json()) >= 1

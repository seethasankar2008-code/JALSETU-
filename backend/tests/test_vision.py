from __future__ import annotations

import os
import tempfile
from pathlib import Path

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient

_tmp_dir = tempfile.mkdtemp(prefix="jalsetu_vision_test_")
os.environ["DATABASE_URL"] = f"sqlite:///{Path(_tmp_dir, 'vision_test.db').as_posix()}"
os.environ["UPLOAD_DIR"] = str(Path(_tmp_dir, "uploads"))
os.environ["SECRET_KEY"] = "test-secret-key-at-least-32-characters-long"

from app.main import app  # noqa: E402


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def _encode_png(img: np.ndarray) -> bytes:
    ok, buf = cv2.imencode(".png", img)
    assert ok
    return buf.tobytes()


def _make_clear_sample() -> bytes:
    rng = np.random.default_rng(7)
    img = np.full((320, 320, 3), (218, 212, 206), dtype=np.uint8)
    # Add crisp subtle container edges so focus score passes cleanly
    cv2.rectangle(img, (28, 28), (292, 292), (120, 128, 134), 3)
    cv2.line(img, (28, 90), (292, 90), (150, 160, 168), 2)
    noise = rng.integers(-6, 7, size=img.shape, dtype=np.int16)
    img = np.clip(img.astype(np.int16) + noise, 0, 255).astype(np.uint8)
    return _encode_png(img)


def _make_algae_sample() -> bytes:
    img = np.full((320, 320, 3), (52, 168, 62), dtype=np.uint8)
    for i in range(0, 320, 24):
        cv2.circle(img, (i, (i * 2) % 320), 10, (32, 130, 42), -1)
    cv2.rectangle(img, (16, 16), (304, 304), (20, 90, 30), 3)
    return _encode_png(img)


def _make_discoloured_sample() -> bytes:
    img = np.full((320, 320, 3), (38, 98, 152), dtype=np.uint8)
    for i in range(0, 320, 28):
        cv2.line(img, (0, i), (320, i), (28, 72, 120), 2)
    cv2.rectangle(img, (20, 20), (300, 300), (25, 65, 110), 4)
    return _encode_png(img)


def _make_particles_sample() -> bytes:
    rng = np.random.default_rng(42)
    img = np.full((320, 320, 3), (205, 205, 202), dtype=np.uint8)
    cv2.rectangle(img, (18, 18), (302, 302), (110, 110, 110), 3)
    for _ in range(140):
        x = int(rng.integers(55, 265))
        y = int(rng.integers(55, 265))
        cv2.circle(img, (x, y), int(rng.integers(2, 4)), (35, 35, 35), -1)
    return _encode_png(img)


def _make_blurry_dark_sample(dark: bool = False, overexposed: bool = False) -> bytes:
    if dark:
        img = np.full((320, 320, 3), (12, 12, 12), dtype=np.uint8)
        cv2.rectangle(img, (20, 20), (300, 300), (28, 28, 28), 3)
        return _encode_png(img)
    if overexposed:
        img = np.full((320, 320, 3), (252, 252, 252), dtype=np.uint8)
        return _encode_png(img)
    # Completely flat/blurred image -> near-zero Laplacian variance
    img = np.full((320, 320, 3), (140, 140, 140), dtype=np.uint8)
    return _encode_png(img)


def test_vision_status_declares_prototype(client: TestClient):
    r = client.get("/api/vision/status")
    assert r.status_code == 200
    body = r.json()
    assert body["active_classifier"]["is_trained_ml_model"] is False
    assert body["active_classifier"]["model_status"] == "rule_based_prototype"


def test_vision_rejects_invalid_and_low_quality_images(client: TestClient):
    # Invalid magic bytes pretending to be PNG
    bad = client.post(
        "/api/vision/analyze",
        data={"source_type": "surface_water"},
        files={"image": ("fake.png", b"not-an-image", "image/png")},
    )
    assert bad.status_code == 400

    # Blurry flat frame
    blurry = client.post(
        "/api/vision/analyze",
        data={"source_type": "surface_water"},
        files={"image": ("blur.png", _make_blurry_dark_sample(), "image/png")},
    )
    assert blurry.status_code == 422
    assert blurry.json()["quality"]["status"] == "rejected"
    assert any(i["code"] == "severe_blur" for i in blurry.json()["quality"]["issues"])

    # Dark / underexposed frame
    dark = client.post(
        "/api/vision/analyze",
        data={"source_type": "groundwater"},
        files={"image": ("dark.png", _make_blurry_dark_sample(dark=True), "image/png")},
    )
    assert dark.status_code == 422
    assert any(i["code"] == "underexposed" for i in dark.json()["quality"]["issues"])

    # Overexposed frame
    bright = client.post(
        "/api/vision/analyze",
        data={"source_type": "surface_water"},
        files={"image": ("bright.png", _make_blurry_dark_sample(overexposed=True), "image/png")},
    )
    assert bright.status_code == 422
    assert any(i["code"] == "overexposed" for i in bright.json()["quality"]["issues"])


def test_vision_analyze_classes_history_and_report(client: TestClient):
    # 1. Clear-looking sample
    r_clear = client.post(
        "/api/vision/analyze",
        data={"source_type": "groundwater", "capture_mode": "camera", "sample_label": "Borewell Bottle"},
        files={"image": ("clear.png", _make_clear_sample(), "image/png")},
    )
    assert r_clear.status_code == 200, r_clear.text
    c_body = r_clear.json()
    assert c_body["predicted_class"] == "clear_looking_water"
    assert c_body["confidence_score"] is None
    assert c_body["is_trained_ml_model"] is False
    assert c_body["features"]["clarity"]["is_measured_ntu"] is False
    assert "rgb" in c_body["features"] and "hsv" in c_body["features"] and "lab" in c_body["features"]
    assert "cannot measure" in c_body["limitations_en"].lower()

    # 2. Algae-like sample
    r_alg = client.post(
        "/api/vision/analyze",
        data={"source_type": "surface_water", "sample_label": "Pond Green Tint"},
        files={"image": ("algae.png", _make_algae_sample(), "image/png")},
    )
    assert r_alg.status_code == 200, r_alg.text
    assert r_alg.json()["predicted_class"] == "algae_like_appearance"

    # 3. Discoloured sample
    r_dis = client.post(
        "/api/vision/analyze",
        data={"source_type": "surface_water", "sample_label": "Brown Drain"},
        files={"image": ("brown.png", _make_discoloured_sample(), "image/png")},
    )
    assert r_dis.status_code == 200, r_dis.text
    assert r_dis.json()["predicted_class"] == "discoloured_water"

    # 4. Particles sample
    r_par = client.post(
        "/api/vision/analyze",
        data={"source_type": "groundwater", "sample_label": "Speckled Glass"},
        files={"image": ("specks.png", _make_particles_sample(), "image/png")},
    )
    assert r_par.status_code == 200, r_par.text
    assert r_par.json()["features"]["particles"]["visible_speck_count"] >= 20
    assert r_par.json()["predicted_class"] == "visible_suspended_particles"

    # 5. History & source_type filter
    h_all = client.get("/api/vision/history")
    assert h_all.status_code == 200
    assert h_all.json()["total"] == 4

    h_gw = client.get("/api/vision/history", params={"source_type": "groundwater"})
    assert h_gw.status_code == 200
    assert h_gw.json()["total"] == 2

    # 6. Fetch report by ID + 404 check
    scan_id = c_body["id"]
    rep = client.get(f"/api/vision/report/{scan_id}")
    assert rep.status_code == 200
    assert rep.json()["scan_code"] == c_body["scan_code"]
    assert client.get("/api/vision/report/999999").status_code == 404

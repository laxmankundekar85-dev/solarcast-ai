import os
import sys
from pathlib import Path
from fastapi.testclient import TestClient

# Ensure app is importable
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from app.main import app  # noqa: E402
from app.optimization.penalty_optimizer import calculate_interval_penalty_inr, optimize_commitments_cvar  # noqa: E402


def test_health_and_seeded_plants():
    with TestClient(app) as client:
        r = client.get("/api/health")
        assert r.status_code == 200
        data = r.json()
        assert data["status"] == "healthy"
        assert data["plants_count"] >= 4

        p = client.get("/api/plants")
        assert p.status_code == 200
        plants = p.json()["plants"]
        assert len(plants) >= 4
        assert all(pl["data_status"] in ("SIMULATED", "HISTORICAL", "LIVE") for pl in plants)


def test_auth_login_and_me():
    with TestClient(app) as client:
        r = client.post("/api/auth/login", json={"email": "mission@solarcast.ai", "password": "SolarCast2026!"})
        assert r.status_code == 200
        token = r.json()["access_token"]
        me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
        assert me.status_code == 200
        assert me.json()["email"] == "mission@solarcast.ai"


def test_cloud_detection_and_optical_flow():
    with TestClient(app) as client:
        r = client.post("/api/cloud/forecast", json={"plant_id": 1, "shift_x": 12, "shift_y": 3})
        assert r.status_code == 200
        body = r.json()
        assert body["detection"]["data_status"] == "SIMULATED"
        assert len(body["motion"]["horizons"]) == 6
        assert [h["horizon_minutes"] for h in body["motion"]["horizons"]] == [15, 30, 45, 60, 90, 120]


def test_solar_forecast_8_intervals():
    with TestClient(app) as client:
        r = client.post("/api/forecast/generation", json={"plant_id": 1, "use_live_weather": False})
        assert r.status_code == 200
        fc = r.json()
        assert len(fc["intervals"]) == 8
        for iv in fc["intervals"]:
            assert iv["lower_bound_mw"] <= iv["predicted_power_mw"] <= iv["upper_bound_mw"]
            assert abs(iv["predicted_energy_mwh"] - iv["predicted_power_mw"] * 0.25) < 0.01


def test_penalty_optimizer_and_gate_closure():
    rule = {
        "name": "Test 10% Band",
        "tolerance_band_pct": 10.0,
        "under_injection_rate_inr_mwh": 3500.0,
        "over_injection_rate_inr_mwh": 2800.0,
        "gate_closure_blocks": 4,
    }
    # 50 MW AvC -> 5 MW tolerance. Actual 25 MW vs 40 MW committed -> 10 MW excess -> 2.5 MWh * 3500 = 8750 INR
    pen = calculate_interval_penalty_inr(25.0, 40.0, 50.0, 10.0, 3500.0, 2800.0)
    assert abs(pen - 8750.0) < 1e-6

    with TestClient(app) as client:
        r = client.post(
            "/api/optimization/recommend",
            json={"plant_id": 1, "risk_preference": "CONSERVATIVE", "respect_gate_closure": True},
        )
        assert r.status_code == 200
        opt = r.json()
        assert len(opt["intervals"]) == 8
        # First 4 blocks must be locked by gate closure
        for i in range(4):
            assert opt["intervals"][i]["revision_allowed"] is False
        # Blocks 5..8 allow revision
        for i in range(4, 8):
            assert opt["intervals"][i]["revision_allowed"] is True


def test_backtesting_and_reports():
    with TestClient(app) as client:
        bt = client.post("/api/backtesting/run", json={"plant_id": 1, "max_intervals": 48})
        assert bt.status_code == 200
        b = bt.json()
        assert b["total_intervals"] == 48
        assert "mae_mw" in b and "rmse_mw" in b

        rep_pdf = client.post("/api/reports/generate", json={"plant_id": 1, "report_format": "pdf"})
        assert rep_pdf.status_code == 200
        dl = client.get(rep_pdf.json()["download_url"])
        assert dl.status_code == 200
        assert dl.headers["content-type"] == "application/pdf"

        rep_csv = client.post("/api/reports/generate", json={"plant_id": 1, "report_format": "csv"})
        assert rep_csv.status_code == 200
        dl_csv = client.get(rep_csv.json()["download_url"])
        assert dl_csv.status_code == 200

import csv
from datetime import datetime, timedelta, timezone
import io
from pathlib import Path
from typing import Any, Dict, List, Optional
import cv2
import numpy as np
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.backtesting.engine import run_zero_leakage_backtest
from app.computer_vision.cloud_engine import detect_clouds_from_frame, forecast_cloud_motion_optical_flow
from app.core.config import settings
from app.core.provenance import DataStatus, now_utc
from app.core.security import create_access_token, get_current_user, hash_password, verify_password
from app.database.session import get_db
from app.forecasting.solar_forecaster import SolarPowerForecaster, estimate_solar_geometry
from app.models.all_models import (
    BacktestingRun,
    DataSource,
    ForecastInterval,
    GenerationForecast,
    GridCommitment,
    OptimizationResult,
    PenaltyRule,
    PlantConfiguration,
    PlantGeneration,
    Report,
    SatelliteMission,
    SolarPlant,
    User,
    UserAlert,
)
from app.optimization.penalty_optimizer import optimize_commitments_cvar
from app.reports.generator import generate_csv_report, generate_pdf_report
from app.satellite.connectors import MosdacConnector, NasaGibsClient, OpenMeteoClient
from app.schemas.api_schemas import (
    BacktestRequest,
    CloudForecastRequest,
    GenerationForecastRequest,
    OptimizationRequest,
    PenaltyRuleCreate,
    PlantCreate,
    PlantUpdate,
    ReportGenerateRequest,
    TokenResponse,
    UserLogin,
    UserRegister,
)

router = APIRouter()
open_meteo = OpenMeteoClient()
nasa_gibs = NasaGibsClient()
mosdac = MosdacConnector()
forecaster = SolarPowerForecaster()


def _plant_to_dict(plant: SolarPlant, db: Session) -> Dict[str, Any]:
    cfg = db.query(PlantConfiguration).filter(PlantConfiguration.plant_id == plant.id).first()
    return {
        "id": plant.id,
        "name": plant.name,
        "region": plant.region,
        "state": plant.state,
        "country": plant.country,
        "latitude": plant.latitude,
        "longitude": plant.longitude,
        "installed_capacity_mw": plant.installed_capacity_mw,
        "available_capacity_mw": plant.available_capacity_mw,
        "status": plant.status,
        "data_status": plant.data_status,
        "configuration": {
            "panel_technology": cfg.panel_technology if cfg else "Mono-PERC",
            "panel_tilt_deg": cfg.panel_tilt_deg if cfg else 23.5,
            "panel_azimuth_deg": cfg.panel_azimuth_deg if cfg else 180.0,
            "panel_efficiency": cfg.panel_efficiency if cfg else 0.21,
            "inverter_capacity_mw": cfg.inverter_capacity_mw if cfg else plant.installed_capacity_mw,
            "grid_substation": cfg.grid_substation if cfg else "220kV Substation",
        },
    }


def _get_plant_or_404(plant_id: int, db: Session) -> SolarPlant:
    plant = db.query(SolarPlant).filter(SolarPlant.id == plant_id).first()
    if not plant:
        raise HTTPException(status_code=404, detail=f"Solar plant {plant_id} not found")
    return plant


# ---------------- HEALTH ----------------
@router.get("/health")
def health_check(db: Session = Depends(get_db)):
    plant_count = db.query(SolarPlant).count()
    return {
        "status": "healthy",
        "service": settings.APP_NAME,
        "database_connected": True,
        "plants_count": plant_count,
        "mosdac_configured": settings.is_mosdac_configured,
        "timestamp": now_utc().isoformat(),
    }


# ---------------- AUTH ----------------
@router.post("/auth/register", response_model=TokenResponse)
def register(payload: UserRegister, db: Session = Depends(get_db)):
    if db.query(User).filter(User.email == payload.email).first():
        raise HTTPException(status_code=400, detail="Email already registered")
    user = User(
        email=payload.email,
        full_name=payload.full_name,
        hashed_password=hash_password(payload.password),
        role="analyst",
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    token = create_access_token(user.email)
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {"id": user.id, "email": user.email, "full_name": user.full_name, "role": user.role},
    }


@router.post("/auth/login", response_model=TokenResponse)
def login(payload: UserLogin, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email).first()
    if not user or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password")
    token = create_access_token(user.email)
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {"id": user.id, "email": user.email, "full_name": user.full_name, "role": user.role},
    }


@router.get("/auth/me")
def get_me(current_user: User = Depends(get_current_user)):
    return {
        "id": current_user.id,
        "email": current_user.email,
        "full_name": current_user.full_name,
        "role": current_user.role,
    }


# ---------------- SOLAR PLANTS ----------------
@router.get("/plants")
def list_plants(db: Session = Depends(get_db)):
    plants = db.query(SolarPlant).order_by(SolarPlant.id).all()
    return {"plants": [_plant_to_dict(p, db) for p in plants]}


@router.post("/plants", status_code=201)
def create_plant(payload: PlantCreate, db: Session = Depends(get_db)):
    plant = SolarPlant(
        name=payload.name,
        region=payload.region,
        state=payload.state,
        country="India",
        latitude=payload.latitude,
        longitude=payload.longitude,
        installed_capacity_mw=payload.installed_capacity_mw,
        available_capacity_mw=payload.available_capacity_mw,
        status="ACTIVE",
        data_status="SIMULATED",
    )
    db.add(plant)
    db.flush()
    db.add(
        PlantConfiguration(
            plant_id=plant.id,
            panel_technology=payload.panel_technology,
            panel_tilt_deg=payload.panel_tilt_deg,
            panel_azimuth_deg=payload.panel_azimuth_deg,
            panel_efficiency=payload.panel_efficiency,
            inverter_capacity_mw=payload.inverter_capacity_mw or payload.installed_capacity_mw * 1.05,
            grid_substation=payload.grid_substation,
        )
    )
    db.commit()
    db.refresh(plant)
    return _plant_to_dict(plant, db)


@router.get("/plants/{plant_id}")
def get_plant(plant_id: int, db: Session = Depends(get_db)):
    plant = _get_plant_or_404(plant_id, db)
    return _plant_to_dict(plant, db)


@router.patch("/plants/{plant_id}")
def update_plant(plant_id: int, payload: PlantUpdate, db: Session = Depends(get_db)):
    plant = _get_plant_or_404(plant_id, db)
    if payload.name is not None:
        plant.name = payload.name
    if payload.available_capacity_mw is not None:
        plant.available_capacity_mw = payload.available_capacity_mw
    if payload.status is not None:
        plant.status = payload.status
    cfg = db.query(PlantConfiguration).filter(PlantConfiguration.plant_id == plant_id).first()
    if cfg:
        if payload.panel_tilt_deg is not None:
            cfg.panel_tilt_deg = payload.panel_tilt_deg
        if payload.panel_technology is not None:
            cfg.panel_technology = payload.panel_technology
    db.commit()
    return _plant_to_dict(plant, db)


@router.delete("/plants/{plant_id}")
def delete_plant(plant_id: int, db: Session = Depends(get_db)):
    plant = _get_plant_or_404(plant_id, db)
    db.delete(plant)
    db.commit()
    return {"deleted": True, "plant_id": plant_id}


@router.get("/plants/{plant_id}/generation")
def get_plant_generation(plant_id: int, limit: int = Query(96, ge=8, le=672), db: Session = Depends(get_db)):
    plant = _get_plant_or_404(plant_id, db)
    rows = (
        db.query(PlantGeneration)
        .filter(PlantGeneration.plant_id == plant_id)
        .order_by(PlantGeneration.timestamp.desc())
        .limit(limit)
        .all()
    )
    rows.reverse()
    return {
        "plant_id": plant_id,
        "plant_name": plant.name,
        "data_status": plant.data_status,
        "records": [
            {
                "timestamp": r.timestamp.isoformat(),
                "actual_power_mw": r.actual_power_mw,
                "actual_energy_mwh": r.actual_energy_mwh,
                "source_name": r.source_name,
                "data_status": r.data_status,
            }
            for r in rows
        ],
    }


@router.post("/plants/{plant_id}/upload-generation")
async def upload_plant_generation_csv(plant_id: int, file: UploadFile = File(...), db: Session = Depends(get_db)):
    plant = _get_plant_or_404(plant_id, db)
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Only .csv files are accepted")

    raw = await file.read()
    if len(raw) > settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024:
        raise HTTPException(status_code=413, detail="CSV exceeds maximum upload size")

    text = raw.decode("utf-8-sig", errors="replace")
    reader = csv.DictReader(io.StringIO(text))
    inserted = 0
    for row in reader:
        ts_str = row.get("timestamp") or row.get("time")
        power_str = row.get("power_mw") or row.get("actual_power_mw")
        if not ts_str or power_str is None:
            continue
        ts = datetime.fromisoformat(ts_str.replace("Z", "+00:00"))
        if ts.tzinfo is None:
            ts = ts.replace(tzinfo=timezone.utc)
        pw = float(power_str)
        db.add(
            PlantGeneration(
                plant_id=plant_id,
                timestamp=ts,
                actual_power_mw=pw,
                actual_energy_mwh=round(pw * 0.25, 4),
                source_name=f"CSV Upload: {file.filename}",
                data_status=DataStatus.HISTORICAL.value,
                quality_flag="VALID",
            )
        )
        inserted += 1

    if inserted == 0:
        raise HTTPException(status_code=400, detail="No valid rows found. Required columns: timestamp, power_mw")

    plant.data_status = DataStatus.HISTORICAL.value
    db.commit()
    return {"plant_id": plant_id, "records_ingested": inserted, "data_status": "HISTORICAL"}


# ---------------- SATELLITES ----------------
@router.get("/satellites/missions")
def list_missions(db: Session = Depends(get_db)):
    missions = db.query(SatelliteMission).all()
    return {
        "mosdac_connection": mosdac.get_connection_status(),
        "missions": [
            {
                "id": m.id,
                "mission_code": m.mission_code,
                "name": m.name,
                "operator": m.operator,
                "orbit_type": m.orbit_type,
                "sub_satellite_lon": m.sub_satellite_lon,
                "altitude_km": m.altitude_km,
                "channels": m.channels,
                "temporal_resolution_min": m.temporal_resolution_min,
                "spatial_resolution_km": m.spatial_resolution_km,
                "access_status": m.access_status,
                "notes": m.notes,
            }
            for m in missions
        ],
    }


@router.get("/satellites/observations")
def get_satellite_observations(date: Optional[str] = None):
    gibs_info = nasa_gibs.get_india_tile_info(date)
    return {
        "nasa_gibs": gibs_info,
        "mosdac": mosdac.get_connection_status(),
    }


@router.get("/satellites/coverage")
def get_satellite_coverage(plant_id: int = 1, db: Session = Depends(get_db)):
    plant = _get_plant_or_404(plant_id, db)
    return {
        "plant_id": plant.id,
        "plant_name": plant.name,
        "coordinates": {"latitude": plant.latitude, "longitude": plant.longitude},
        "satellites": [
            {"mission": "INSAT-3DR", "sub_satellite_lon": 74.0, "elevation_deg": 57.4, "coverage": "Full India Disk"},
            {"mission": "INSAT-3D", "sub_satellite_lon": 82.0, "elevation_deg": 55.1, "coverage": "Full India Disk"},
            {"mission": "INSAT-3DS", "sub_satellite_lon": 82.0, "elevation_deg": 55.1, "coverage": "Full India Disk"},
        ],
        "geometry_status": "EDUCATIONAL_SIMULATION",
    }


@router.post("/satellites/upload")
async def upload_satellite_image(file: UploadFile = File(...)):
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Upload a valid PNG/JPEG satellite image")
    raw = await file.read()
    if len(raw) > settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Image too large")
    arr = np.frombuffer(raw, np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        raise HTTPException(status_code=400, detail="Could not decode image")
    img_rgb = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
    img_resized = cv2.resize(img_rgb, (256, 256))
    det = detect_clouds_from_frame(img_resized, data_status=DataStatus.HISTORICAL)
    det.pop("binary_mask", None)
    return det


# ---------------- CLOUD INTELLIGENCE ----------------
@router.post("/cloud/detect")
def detect_clouds(plant_id: int = 1, db: Session = Depends(get_db)):
    plant = _get_plant_or_404(plant_id, db)
    seq = mosdac.generate_simulated_insat_sequence(plant.latitude, plant.longitude)
    det = detect_clouds_from_frame(seq["frame_t1"], data_status=DataStatus.SIMULATED)
    det.pop("binary_mask", None)
    return {
        "plant_id": plant.id,
        "plant_name": plant.name,
        "mission": seq["mission"],
        "channel": seq["channel"],
        "note": seq["note"],
        **det,
    }


@router.post("/cloud/forecast")
def forecast_clouds(payload: CloudForecastRequest, db: Session = Depends(get_db)):
    plant = _get_plant_or_404(payload.plant_id, db)
    seq = mosdac.generate_simulated_insat_sequence(
        plant.latitude, plant.longitude, shift_x=payload.shift_x, shift_y=payload.shift_y
    )
    det = detect_clouds_from_frame(seq["frame_t1"], data_status=DataStatus.SIMULATED)
    det.pop("binary_mask", None)
    motion = forecast_cloud_motion_optical_flow(
        seq["frame_t0"], seq["frame_t1"], data_status=DataStatus.SIMULATED
    )
    return {
        "plant_id": plant.id,
        "plant_name": plant.name,
        "mission": seq["mission"],
        "note": seq["note"],
        "detection": det,
        "motion": motion,
    }


@router.get("/cloud/movement")
def get_cloud_movement(plant_id: int = 1, db: Session = Depends(get_db)):
    return forecast_clouds(CloudForecastRequest(plant_id=plant_id), db)


@router.get("/cloud/coverage")
def get_cloud_coverage(plant_id: int = 1, db: Session = Depends(get_db)):
    return detect_clouds(plant_id=plant_id, db=db)


# ---------------- WEATHER ----------------
@router.get("/weather")
def get_weather(plant_id: int = 1, db: Session = Depends(get_db)):
    plant = _get_plant_or_404(plant_id, db)
    res = open_meteo.fetch_15min_forecast(plant.latitude, plant.longitude, forecast_days=1)
    now = now_utc()
    current = None
    if res["records"]:
        current = min(res["records"], key=lambda r: abs((r["timestamp"] - now).total_seconds()))
    return {
        "plant_id": plant.id,
        "plant_name": plant.name,
        "source_name": res["source_name"],
        "status": res["status"],
        "retrieval_time": res["retrieval_time"].isoformat(),
        "current": current,
        "error": res["error"],
    }


@router.get("/weather/forecast")
def get_weather_forecast(plant_id: int = 1, db: Session = Depends(get_db)):
    plant = _get_plant_or_404(plant_id, db)
    res = open_meteo.fetch_15min_forecast(plant.latitude, plant.longitude, forecast_days=1)
    return {
        "plant_id": plant.id,
        "plant_name": plant.name,
        "source_name": res["source_name"],
        "status": res["status"],
        "retrieval_time": res["retrieval_time"].isoformat(),
        "records": res["records"][:32],
        "error": res["error"],
    }


# ---------------- SOLAR FORECASTING ----------------
def _build_forecast_for_plant(
    plant: SolarPlant,
    db: Session,
    use_live_weather: bool = True,
    what_if_cloud_cover_pct: Optional[float] = None,
) -> Dict[str, Any]:
    gen_rows = (
        db.query(PlantGeneration)
        .filter(PlantGeneration.plant_id == plant.id)
        .order_by(PlantGeneration.timestamp.asc())
        .all()
    )
    history = [{"timestamp": r.timestamp, "actual_power_mw": r.actual_power_mw} for r in gen_rows]
    if len(history) < 40:
        raise HTTPException(status_code=400, detail="Need at least 40 historical intervals for this plant.")

    weather_records = []
    weather_status = DataStatus.SIMULATED
    if use_live_weather:
        om = open_meteo.fetch_15min_forecast(plant.latitude, plant.longitude, forecast_days=1)
        if om["status"] == DataStatus.LIVE and om["records"]:
            weather_records = om["records"]
            weather_status = DataStatus.LIVE

    if what_if_cloud_cover_pct is not None:
        now = now_utc().replace(second=0, microsecond=0)
        weather_records = [
            {
                "timestamp": now + timedelta(minutes=15 * i),
                "cloud_cover_pct": what_if_cloud_cover_pct,
                "temperature_c": 31.0,
                "wind_speed_mps": 4.2,
                "ghi_wm2": None,
            }
            for i in range(1, 10)
        ]
        weather_status = DataStatus.SIMULATED

    seq = mosdac.generate_simulated_insat_sequence(plant.latitude, plant.longitude)
    motion = forecast_cloud_motion_optical_flow(seq["frame_t0"], seq["frame_t1"])

    fc = forecaster.forecast_next_8_intervals(
        plant=_plant_to_dict(plant, db),
        history_records=history,
        weather_records=weather_records,
        cloud_horizons=None if what_if_cloud_cover_pct is not None else motion["horizons"],
    )
    fc["weather_source_status"] = weather_status
    fc["cloud_arrival_eta_minutes"] = motion["arrival_eta_minutes"]
    fc["plant_id"] = plant.id
    fc["plant_name"] = plant.name
    return fc


@router.post("/forecast/generation")
def forecast_generation(payload: GenerationForecastRequest, db: Session = Depends(get_db)):
    plant = _get_plant_or_404(payload.plant_id, db)
    fc = _build_forecast_for_plant(
        plant, db, use_live_weather=payload.use_live_weather, what_if_cloud_cover_pct=payload.what_if_cloud_cover_pct
    )

    # Persist forecast
    db_fc = GenerationForecast(
        plant_id=plant.id,
        model_name=fc["model_name"],
        model_version=fc["model_version"],
        overall_confidence=fc["overall_confidence"],
        explanation_text=fc["explanation_text"],
        feature_importance=fc["feature_importance"],
        data_status=fc["data_status"].value,
    )
    db.add(db_fc)
    db.flush()
    for iv in fc["intervals"]:
        db.add(
            ForecastInterval(
                forecast_id=db_fc.id,
                interval_index=iv["interval_index"],
                interval_start=iv["interval_start"],
                interval_end=iv["interval_end"],
                predicted_power_mw=iv["predicted_power_mw"],
                predicted_energy_mwh=iv["predicted_energy_mwh"],
                lower_bound_mw=iv["lower_bound_mw"],
                upper_bound_mw=iv["upper_bound_mw"],
                expected_ghi_wm2=iv["expected_ghi_wm2"],
                expected_cloud_cover_pct=iv["expected_cloud_cover_pct"],
                confidence=iv["confidence"],
            )
        )
    db.commit()
    fc["forecast_id"] = db_fc.id
    return fc


@router.get("/forecast/history")
def forecast_history(plant_id: int = 1, limit: int = 10, db: Session = Depends(get_db)):
    rows = (
        db.query(GenerationForecast)
        .filter(GenerationForecast.plant_id == plant_id)
        .order_by(GenerationForecast.issued_at.desc())
        .limit(limit)
        .all()
    )
    return {
        "plant_id": plant_id,
        "forecasts": [
            {
                "id": f.id,
                "issued_at": f.issued_at.isoformat(),
                "model_name": f.model_name,
                "overall_confidence": f.overall_confidence,
                "explanation_text": f.explanation_text,
                "data_status": f.data_status,
            }
            for f in rows
        ],
    }


@router.get("/forecast/metrics")
def forecast_metrics(plant_id: int = 1, db: Session = Depends(get_db)):
    plant = _get_plant_or_404(plant_id, db)
    fc = _build_forecast_for_plant(plant, db, use_live_weather=False)
    return {
        "plant_id": plant.id,
        "evaluation_metrics": fc["evaluation_metrics"],
        "feature_importance": fc["feature_importance"],
        "data_status": plant.data_status,
    }


# ---------------- OPTIMIZATION & PENALTY RULES ----------------
@router.get("/optimization/rules")
def list_penalty_rules(db: Session = Depends(get_db)):
    rules = db.query(PenaltyRule).all()
    return {
        "rules": [
            {
                "id": r.id,
                "name": r.name,
                "jurisdiction": r.jurisdiction,
                "tolerance_band_pct": r.tolerance_band_pct,
                "under_injection_rate_inr_mwh": r.under_injection_rate_inr_mwh,
                "over_injection_rate_inr_mwh": r.over_injection_rate_inr_mwh,
                "acp_reference_inr_mwh": r.acp_reference_inr_mwh,
                "gate_closure_blocks": r.gate_closure_blocks,
                "max_daily_revisions": r.max_daily_revisions,
                "is_default": r.is_default,
                "notes": r.notes,
            }
            for r in rules
        ]
    }


@router.post("/optimization/rules", status_code=201)
def create_penalty_rule(payload: PenaltyRuleCreate, db: Session = Depends(get_db)):
    rule = PenaltyRule(**payload.model_dump())
    db.add(rule)
    db.commit()
    db.refresh(rule)
    return {"id": rule.id, "name": rule.name}


@router.post("/optimization/recommend")
def recommend_commitment(payload: OptimizationRequest, db: Session = Depends(get_db)):
    plant = _get_plant_or_404(payload.plant_id, db)
    rule = (
        db.query(PenaltyRule).filter(PenaltyRule.id == payload.rule_id).first()
        if payload.rule_id
        else db.query(PenaltyRule).filter(PenaltyRule.is_default == True).first()  # noqa: E712
    )
    if not rule:
        raise HTTPException(status_code=404, detail="No penalty rule configured")

    fc = _build_forecast_for_plant(
        plant, db, use_live_weather=True, what_if_cloud_cover_pct=payload.what_if_cloud_cover_pct
    )
    intervals = fc["intervals"]

    if payload.original_commitments_mw and len(payload.original_commitments_mw) == 8:
        orig_comm = payload.original_commitments_mw
    else:
        # Clear-sky day-ahead schedule baseline
        orig_comm = []
        for iv in intervals:
            geom = estimate_solar_geometry(plant.latitude, plant.longitude, iv["interval_start"])
            clear_mw = round(plant.available_capacity_mw * 0.84 * min(1.0, geom["clear_sky_ghi_wm2"] / 950.0), 3)
            orig_comm.append(clear_mw if geom["solar_elevation_deg"] > 0 else 0.0)

    rule_dict = {
        "name": rule.name,
        "tolerance_band_pct": rule.tolerance_band_pct,
        "under_injection_rate_inr_mwh": rule.under_injection_rate_inr_mwh,
        "over_injection_rate_inr_mwh": rule.over_injection_rate_inr_mwh,
        "gate_closure_blocks": rule.gate_closure_blocks,
    }

    opt = optimize_commitments_cvar(
        intervals=intervals,
        original_commitments_mw=orig_comm,
        available_capacity_mw=plant.available_capacity_mw,
        rule=rule_dict,
        risk_preference=payload.risk_preference,
        remaining_revisions=payload.remaining_revisions,
        respect_gate_closure=payload.respect_gate_closure,
    )

    db_opt = OptimizationResult(
        plant_id=plant.id,
        rule_id=rule.id,
        risk_preference=opt["risk_preference"],
        original_total_penalty_inr=opt["original_total_penalty_inr"],
        optimized_total_penalty_inr=opt["optimized_total_penalty_inr"],
        expected_savings_inr=opt["expected_savings_inr"],
        cvar_95_inr=opt["cvar_95_inr"],
        intervals_payload=opt["intervals"],
        data_status=opt["data_status"].value,
    )
    db.add(db_opt)
    db.commit()

    return {
        "plant_id": plant.id,
        "plant_name": plant.name,
        "rule": rule_dict,
        "forecast_explanation": fc["explanation_text"],
        **opt,
    }


@router.post("/optimization/simulate")
def simulate_what_if(payload: OptimizationRequest, db: Session = Depends(get_db)):
    return recommend_commitment(payload, db)


@router.get("/optimization/history")
def optimization_history(plant_id: int = 1, limit: int = 15, db: Session = Depends(get_db)):
    rows = (
        db.query(OptimizationResult)
        .filter(OptimizationResult.plant_id == plant_id)
        .order_by(OptimizationResult.created_at.desc())
        .limit(limit)
        .all()
    )
    return {
        "plant_id": plant_id,
        "history": [
            {
                "id": r.id,
                "created_at": r.created_at.isoformat(),
                "risk_preference": r.risk_preference,
                "original_total_penalty_inr": r.original_total_penalty_inr,
                "optimized_total_penalty_inr": r.optimized_total_penalty_inr,
                "expected_savings_inr": r.expected_savings_inr,
                "cvar_95_inr": r.cvar_95_inr,
                "data_status": r.data_status,
            }
            for r in rows
        ],
    }


@router.get("/optimization/financial-impact")
def financial_impact_summary(plant_id: int = 1, db: Session = Depends(get_db)):
    plant = _get_plant_or_404(plant_id, db)
    bt_res = run_backtest(BacktestRequest(plant_id=plant_id, max_intervals=96), db)
    daily_savings = bt_res["savings_inr"]
    return {
        "plant_id": plant.id,
        "plant_name": plant.name,
        "data_status": bt_res["data_status"],
        "note": "Projections extrapolated from backtest window; SIMULATED plant data is illustrative.",
        "window_original_penalty_inr": bt_res["original_penalty_inr"],
        "window_optimized_penalty_inr": bt_res["optimized_penalty_inr"],
        "window_savings_inr": daily_savings,
        "savings_pct": bt_res["savings_pct"],
        "high_risk_intervals": bt_res["high_risk_intervals"],
        "projected_monthly_savings_inr": round(daily_savings * 30.0, 2),
        "projected_annual_savings_inr": round(daily_savings * 365.0, 2),
    }


# ---------------- BACKTESTING ----------------
@router.post("/backtesting/run")
def run_backtest(payload: BacktestRequest, db: Session = Depends(get_db)):
    plant = _get_plant_or_404(payload.plant_id, db)
    rule = (
        db.query(PenaltyRule).filter(PenaltyRule.id == payload.rule_id).first()
        if payload.rule_id
        else db.query(PenaltyRule).filter(PenaltyRule.is_default == True).first()  # noqa: E712
    )
    if not rule:
        raise HTTPException(status_code=404, detail="Penalty rule not found")

    gen_rows = (
        db.query(PlantGeneration)
        .filter(PlantGeneration.plant_id == plant.id)
        .order_by(PlantGeneration.timestamp.asc())
        .all()
    )
    comm_rows = db.query(GridCommitment).filter(GridCommitment.plant_id == plant.id).all()
    comm_map = {c.interval_start.isoformat(): c.committed_power_mw for c in comm_rows}

    res = run_zero_leakage_backtest(
        plant=_plant_to_dict(plant, db),
        generation_records=[{"timestamp": g.timestamp, "actual_power_mw": g.actual_power_mw} for g in gen_rows],
        commitments_map=comm_map,
        rule={
            "name": rule.name,
            "tolerance_band_pct": rule.tolerance_band_pct,
            "under_injection_rate_inr_mwh": rule.under_injection_rate_inr_mwh,
            "over_injection_rate_inr_mwh": rule.over_injection_rate_inr_mwh,
            "gate_closure_blocks": rule.gate_closure_blocks,
        },
        risk_preference=payload.risk_preference,
        max_intervals=payload.max_intervals,
    )

    run_rec = BacktestingRun(
        plant_id=plant.id,
        rule_id=rule.id,
        start_time=gen_rows[0].timestamp,
        end_time=gen_rows[-1].timestamp,
        risk_preference=payload.risk_preference,
        mae_mw=res["mae_mw"],
        rmse_mw=res["rmse_mw"],
        r2_score=res["r2_score"],
        original_penalty_inr=res["original_penalty_inr"],
        optimized_penalty_inr=res["optimized_penalty_inr"],
        savings_inr=res["savings_inr"],
        savings_pct=res["savings_pct"],
        results_payload=res["timeline"][:48],
        data_status=res["data_status"].value,
    )
    db.add(run_rec)
    db.commit()
    db.refresh(run_rec)
    return {"run_id": run_rec.id, "plant_id": plant.id, "plant_name": plant.name, **res}


@router.get("/backtesting/results")
def list_backtest_results(plant_id: Optional[int] = None, db: Session = Depends(get_db)):
    q = db.query(BacktestingRun)
    if plant_id:
        q = q.filter(BacktestingRun.plant_id == plant_id)
    runs = q.order_by(BacktestingRun.created_at.desc()).limit(20).all()
    return {
        "runs": [
            {
                "id": r.id,
                "plant_id": r.plant_id,
                "risk_preference": r.risk_preference,
                "mae_mw": r.mae_mw,
                "rmse_mw": r.rmse_mw,
                "r2_score": r.r2_score,
                "original_penalty_inr": r.original_penalty_inr,
                "optimized_penalty_inr": r.optimized_penalty_inr,
                "savings_inr": r.savings_inr,
                "savings_pct": r.savings_pct,
                "data_status": r.data_status,
                "created_at": r.created_at.isoformat(),
            }
            for r in runs
        ]
    }


@router.get("/backtesting/{run_id}")
def get_backtest_run(run_id: int, db: Session = Depends(get_db)):
    r = db.query(BacktestingRun).filter(BacktestingRun.id == run_id).first()
    if not r:
        raise HTTPException(status_code=404, detail="Backtest run not found")
    return {
        "id": r.id,
        "plant_id": r.plant_id,
        "mae_mw": r.mae_mw,
        "rmse_mw": r.rmse_mw,
        "r2_score": r.r2_score,
        "original_penalty_inr": r.original_penalty_inr,
        "optimized_penalty_inr": r.optimized_penalty_inr,
        "savings_inr": r.savings_inr,
        "savings_pct": r.savings_pct,
        "timeline": r.results_payload,
        "data_status": r.data_status,
    }


# ---------------- REPORTS ----------------
@router.get("/reports")
def list_reports(db: Session = Depends(get_db)):
    rows = db.query(Report).order_by(Report.created_at.desc()).limit(30).all()
    return {
        "reports": [
            {
                "id": r.id,
                "plant_id": r.plant_id,
                "title": r.title,
                "report_format": r.report_format,
                "data_status": r.data_status,
                "created_at": r.created_at.isoformat(),
                "download_url": f"/api/reports/{r.id}/download",
            }
            for r in rows
        ]
    }


@router.post("/reports/generate")
def create_report(payload: ReportGenerateRequest, db: Session = Depends(get_db)):
    plant = _get_plant_or_404(payload.plant_id, db)
    plant_dict = _plant_to_dict(plant, db)
    fc = _build_forecast_for_plant(plant, db, use_live_weather=True)
    rule = db.query(PenaltyRule).filter(PenaltyRule.is_default == True).first()  # noqa: E712
    orig_comm = [iv["predicted_power_mw"] * 1.12 for iv in fc["intervals"]]
    opt = optimize_commitments_cvar(
        intervals=fc["intervals"],
        original_commitments_mw=orig_comm,
        available_capacity_mw=plant.available_capacity_mw,
        rule={
            "name": rule.name,
            "tolerance_band_pct": rule.tolerance_band_pct,
            "under_injection_rate_inr_mwh": rule.under_injection_rate_inr_mwh,
            "over_injection_rate_inr_mwh": rule.over_injection_rate_inr_mwh,
            "gate_closure_blocks": rule.gate_closure_blocks,
        },
        risk_preference=payload.risk_preference,
    )

    stem = f"solarcast_plant{plant.id}_{datetime.now(timezone.utc).strftime('%Y%m%d_%H%M%S')}"
    fmt = payload.report_format.lower()
    if fmt == "csv":
        out_path = generate_csv_report(stem, plant_dict, fc["intervals"], opt["intervals"])
    else:
        fmt = "pdf"
        out_path = generate_pdf_report(stem, plant_dict, fc, opt)

    rep = Report(
        plant_id=plant.id,
        title=f"{plant.name} — Forecast & Optimization ({fmt.upper()})",
        report_format=fmt.upper(),
        file_path=str(out_path),
        data_status=plant.data_status,
    )
    db.add(rep)
    db.commit()
    db.refresh(rep)
    return {
        "id": rep.id,
        "title": rep.title,
        "report_format": rep.report_format,
        "download_url": f"/api/reports/{rep.id}/download",
    }


@router.get("/reports/{report_id}/download")
def download_report(report_id: int, db: Session = Depends(get_db)):
    rep = db.query(Report).filter(Report.id == report_id).first()
    if not rep or not Path(rep.file_path).exists():
        raise HTTPException(status_code=404, detail="Report file not found")
    media = "application/pdf" if rep.report_format == "PDF" else "text/csv"
    return FileResponse(rep.file_path, media_type=media, filename=Path(rep.file_path).name)


# ---------------- DATA QUALITY & ALERTS ----------------
@router.get("/data-quality/sources")
def get_data_sources(db: Session = Depends(get_db)):
    sources = db.query(DataSource).all()
    return {
        "sources": [
            {
                "id": s.id,
                "name": s.name,
                "source_type": s.source_type,
                "status": s.status,
                "requires_credentials": s.requires_credentials,
                "quality_score": s.quality_score,
                "last_checked_at": s.last_checked_at.isoformat(),
                "notes": s.notes,
            }
            for s in sources
        ]
    }


@router.get("/alerts")
def list_alerts(db: Session = Depends(get_db)):
    alerts = db.query(UserAlert).order_by(UserAlert.created_at.desc()).limit(25).all()
    return {
        "alerts": [
            {
                "id": a.id,
                "plant_id": a.plant_id,
                "severity": a.severity,
                "category": a.category,
                "title": a.title,
                "message": a.message,
                "is_acknowledged": a.is_acknowledged,
                "data_status": a.data_status,
                "created_at": a.created_at.isoformat(),
            }
            for a in alerts
        ]
    }


@router.post("/alerts/{alert_id}/ack")
def acknowledge_alert(alert_id: int, db: Session = Depends(get_db)):
    alert = db.query(UserAlert).filter(UserAlert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    alert.is_acknowledged = True
    db.commit()
    return {"id": alert.id, "is_acknowledged": True}

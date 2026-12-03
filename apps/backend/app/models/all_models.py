from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    JSON,
    String,
    Text,
)
from sqlalchemy.orm import relationship
from app.database.session import Base


def utcnow():
    return datetime.now(timezone.utc)


# 1. users
class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), unique=True, nullable=False, index=True)
    full_name = Column(String(255), nullable=False)
    hashed_password = Column(String(255), nullable=False)
    role = Column(String(50), default="analyst", nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


# 2. solar_plants
class SolarPlant(Base):
    __tablename__ = "solar_plants"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(200), nullable=False, index=True)
    region = Column(String(120), nullable=False)
    state = Column(String(120), nullable=False)
    country = Column(String(80), default="India", nullable=False)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    installed_capacity_mw = Column(Float, nullable=False)
    available_capacity_mw = Column(Float, nullable=False)
    status = Column(String(40), default="ACTIVE", nullable=False)
    data_status = Column(String(30), default="SIMULATED", nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    configurations = relationship("PlantConfiguration", back_populates="plant", cascade="all, delete-orphan")
    generation_records = relationship("PlantGeneration", back_populates="plant", cascade="all, delete-orphan")
    forecasts = relationship("GenerationForecast", back_populates="plant", cascade="all, delete-orphan")

    __table_args__ = (
        CheckConstraint("latitude >= -90 AND latitude <= 90", name="ck_plant_lat"),
        CheckConstraint("longitude >= -180 AND longitude <= 180", name="ck_plant_lon"),
        CheckConstraint("installed_capacity_mw > 0", name="ck_plant_cap"),
        Index("ix_solar_plants_coords", "latitude", "longitude"),
    )


# 3. plant_configurations
class PlantConfiguration(Base):
    __tablename__ = "plant_configurations"

    id = Column(Integer, primary_key=True, index=True)
    plant_id = Column(Integer, ForeignKey("solar_plants.id", ondelete="CASCADE"), nullable=False, index=True)
    panel_technology = Column(String(100), default="Mono-PERC Bifacial", nullable=False)
    panel_tilt_deg = Column(Float, default=23.5, nullable=False)
    panel_azimuth_deg = Column(Float, default=180.0, nullable=False)
    panel_efficiency = Column(Float, default=0.212, nullable=False)
    inverter_capacity_mw = Column(Float, nullable=False)
    temp_coefficient_pct = Column(Float, default=-0.35, nullable=False)
    grid_substation = Column(String(150), default="220kV Pooling Substation", nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    plant = relationship("SolarPlant", back_populates="configurations")


# 4. satellite_missions
class SatelliteMission(Base):
    __tablename__ = "satellite_missions"

    id = Column(Integer, primary_key=True, index=True)
    mission_code = Column(String(50), unique=True, nullable=False, index=True)
    name = Column(String(150), nullable=False)
    operator = Column(String(100), nullable=False)
    orbit_type = Column(String(80), nullable=False)
    sub_satellite_lon = Column(Float, nullable=True)
    altitude_km = Column(Float, nullable=False)
    channels = Column(JSON, nullable=False)
    temporal_resolution_min = Column(Integer, nullable=False)
    spatial_resolution_km = Column(Float, nullable=False)
    access_status = Column(String(40), default="UNAVAILABLE", nullable=False)
    notes = Column(Text, nullable=True)


# 5. satellite_observations
class SatelliteObservation(Base):
    __tablename__ = "satellite_observations"

    id = Column(Integer, primary_key=True, index=True)
    mission_id = Column(Integer, ForeignKey("satellite_missions.id", ondelete="CASCADE"), nullable=False, index=True)
    observation_time = Column(DateTime(timezone=True), nullable=False, index=True)
    retrieval_time = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    channel = Column(String(60), nullable=False)
    bbox_wkt = Column(String(255), nullable=False)
    storage_uri = Column(String(500), nullable=False)
    processing_status = Column(String(40), default="PROCESSED", nullable=False)
    data_status = Column(String(30), nullable=False)
    quality_score = Column(Float, default=1.0, nullable=False)
    metadata_json = Column(JSON, nullable=True)


# 6. cloud_masks
class CloudMask(Base):
    __tablename__ = "cloud_masks"

    id = Column(Integer, primary_key=True, index=True)
    observation_id = Column(Integer, ForeignKey("satellite_observations.id", ondelete="CASCADE"), nullable=False, index=True)
    plant_id = Column(Integer, ForeignKey("solar_plants.id", ondelete="CASCADE"), nullable=False, index=True)
    cloud_cover_pct = Column(Float, nullable=False)
    cloud_density_class = Column(String(40), nullable=False)
    optical_depth_est = Column(Float, nullable=True)
    mask_uri = Column(String(500), nullable=True)
    model_version = Column(String(80), nullable=False)
    data_status = Column(String(30), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


# 7. cloud_motion_predictions
class CloudMotionPrediction(Base):
    __tablename__ = "cloud_motion_predictions"

    id = Column(Integer, primary_key=True, index=True)
    plant_id = Column(Integer, ForeignKey("solar_plants.id", ondelete="CASCADE"), nullable=False, index=True)
    issued_at = Column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)
    horizon_minutes = Column(Integer, nullable=False)
    velocity_u_mps = Column(Float, nullable=False)
    velocity_v_mps = Column(Float, nullable=False)
    direction_deg = Column(Float, nullable=False)
    predicted_cloud_cover_pct = Column(Float, nullable=False)
    arrival_eta_minutes = Column(Float, nullable=True)
    confidence = Column(Float, nullable=False)
    method = Column(String(80), nullable=False)
    data_status = Column(String(30), nullable=False)


# 8. weather_observations
class WeatherObservation(Base):
    __tablename__ = "weather_observations"

    id = Column(Integer, primary_key=True, index=True)
    plant_id = Column(Integer, ForeignKey("solar_plants.id", ondelete="CASCADE"), nullable=False, index=True)
    observation_time = Column(DateTime(timezone=True), nullable=False, index=True)
    retrieval_time = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    temperature_c = Column(Float, nullable=False)
    humidity_pct = Column(Float, nullable=True)
    wind_speed_mps = Column(Float, nullable=False)
    wind_direction_deg = Column(Float, nullable=True)
    cloud_cover_pct = Column(Float, nullable=False)
    precipitation_mm = Column(Float, default=0.0, nullable=False)
    source_name = Column(String(100), nullable=False)
    data_status = Column(String(30), nullable=False)


# 9. solar_irradiance_observations
class SolarIrradianceObservation(Base):
    __tablename__ = "solar_irradiance_observations"

    id = Column(Integer, primary_key=True, index=True)
    plant_id = Column(Integer, ForeignKey("solar_plants.id", ondelete="CASCADE"), nullable=False, index=True)
    observation_time = Column(DateTime(timezone=True), nullable=False, index=True)
    retrieval_time = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    ghi_wm2 = Column(Float, nullable=False)
    dni_wm2 = Column(Float, nullable=True)
    dhi_wm2 = Column(Float, nullable=True)
    solar_elevation_deg = Column(Float, nullable=True)
    clear_sky_ghi_wm2 = Column(Float, nullable=True)
    source_name = Column(String(100), nullable=False)
    data_status = Column(String(30), nullable=False)


# 10. plant_generation
class PlantGeneration(Base):
    __tablename__ = "plant_generation"

    id = Column(Integer, primary_key=True, index=True)
    plant_id = Column(Integer, ForeignKey("solar_plants.id", ondelete="CASCADE"), nullable=False, index=True)
    timestamp = Column(DateTime(timezone=True), nullable=False, index=True)
    actual_power_mw = Column(Float, nullable=False)
    actual_energy_mwh = Column(Float, nullable=False)
    source_name = Column(String(100), nullable=False)
    data_status = Column(String(30), nullable=False)
    quality_flag = Column(String(40), default="VALID", nullable=False)

    plant = relationship("SolarPlant", back_populates="generation_records")

    __table_args__ = (
        Index("ix_plant_gen_plant_time", "plant_id", "timestamp"),
    )


# 11. generation_forecasts
class GenerationForecast(Base):
    __tablename__ = "generation_forecasts"

    id = Column(Integer, primary_key=True, index=True)
    plant_id = Column(Integer, ForeignKey("solar_plants.id", ondelete="CASCADE"), nullable=False, index=True)
    issued_at = Column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)
    model_name = Column(String(100), nullable=False)
    model_version = Column(String(50), nullable=False)
    horizon_minutes = Column(Integer, default=120, nullable=False)
    overall_confidence = Column(Float, nullable=False)
    explanation_text = Column(Text, nullable=True)
    feature_importance = Column(JSON, nullable=True)
    data_status = Column(String(30), nullable=False)

    plant = relationship("SolarPlant", back_populates="forecasts")
    intervals = relationship("ForecastInterval", back_populates="forecast", cascade="all, delete-orphan")


# 12. forecast_intervals
class ForecastInterval(Base):
    __tablename__ = "forecast_intervals"

    id = Column(Integer, primary_key=True, index=True)
    forecast_id = Column(Integer, ForeignKey("generation_forecasts.id", ondelete="CASCADE"), nullable=False, index=True)
    interval_index = Column(Integer, nullable=False)
    interval_start = Column(DateTime(timezone=True), nullable=False)
    interval_end = Column(DateTime(timezone=True), nullable=False)
    predicted_power_mw = Column(Float, nullable=False)
    predicted_energy_mwh = Column(Float, nullable=False)
    lower_bound_mw = Column(Float, nullable=False)
    upper_bound_mw = Column(Float, nullable=False)
    expected_ghi_wm2 = Column(Float, nullable=False)
    expected_cloud_cover_pct = Column(Float, nullable=False)
    confidence = Column(Float, nullable=False)

    forecast = relationship("GenerationForecast", back_populates="intervals")


# 13. grid_commitments
class GridCommitment(Base):
    __tablename__ = "grid_commitments"

    id = Column(Integer, primary_key=True, index=True)
    plant_id = Column(Integer, ForeignKey("solar_plants.id", ondelete="CASCADE"), nullable=False, index=True)
    interval_start = Column(DateTime(timezone=True), nullable=False, index=True)
    interval_end = Column(DateTime(timezone=True), nullable=False)
    committed_power_mw = Column(Float, nullable=False)
    revision_number = Column(Integer, default=0, nullable=False)
    is_locked_gate_closure = Column(Boolean, default=False, nullable=False)
    data_status = Column(String(30), default="SIMULATED", nullable=False)


# 14. penalty_rules
class PenaltyRule(Base):
    __tablename__ = "penalty_rules"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(150), unique=True, nullable=False)
    jurisdiction = Column(String(100), nullable=False)
    tolerance_band_pct = Column(Float, nullable=False)
    under_injection_rate_inr_mwh = Column(Float, nullable=False)
    over_injection_rate_inr_mwh = Column(Float, nullable=False)
    acp_reference_inr_mwh = Column(Float, nullable=False)
    gate_closure_blocks = Column(Integer, default=4, nullable=False)
    max_daily_revisions = Column(Integer, default=16, nullable=False)
    is_default = Column(Boolean, default=False, nullable=False)
    notes = Column(Text, nullable=True)


# 15. optimization_results
class OptimizationResult(Base):
    __tablename__ = "optimization_results"

    id = Column(Integer, primary_key=True, index=True)
    plant_id = Column(Integer, ForeignKey("solar_plants.id", ondelete="CASCADE"), nullable=False, index=True)
    forecast_id = Column(Integer, ForeignKey("generation_forecasts.id", ondelete="SET NULL"), nullable=True)
    rule_id = Column(Integer, ForeignKey("penalty_rules.id", ondelete="SET NULL"), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)
    risk_preference = Column(String(30), nullable=False)
    original_total_penalty_inr = Column(Float, nullable=False)
    optimized_total_penalty_inr = Column(Float, nullable=False)
    expected_savings_inr = Column(Float, nullable=False)
    cvar_95_inr = Column(Float, nullable=False)
    intervals_payload = Column(JSON, nullable=False)
    data_status = Column(String(30), nullable=False)


# 16. backtesting_runs
class BacktestingRun(Base):
    __tablename__ = "backtesting_runs"

    id = Column(Integer, primary_key=True, index=True)
    plant_id = Column(Integer, ForeignKey("solar_plants.id", ondelete="CASCADE"), nullable=False, index=True)
    rule_id = Column(Integer, ForeignKey("penalty_rules.id", ondelete="SET NULL"), nullable=True)
    start_time = Column(DateTime(timezone=True), nullable=False)
    end_time = Column(DateTime(timezone=True), nullable=False)
    risk_preference = Column(String(30), nullable=False)
    mae_mw = Column(Float, nullable=False)
    rmse_mw = Column(Float, nullable=False)
    r2_score = Column(Float, nullable=True)
    original_penalty_inr = Column(Float, nullable=False)
    optimized_penalty_inr = Column(Float, nullable=False)
    savings_inr = Column(Float, nullable=False)
    savings_pct = Column(Float, nullable=False)
    results_payload = Column(JSON, nullable=False)
    data_status = Column(String(30), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


# 17. model_registry
class ModelRegistry(Base):
    __tablename__ = "model_registry"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    task_type = Column(String(60), nullable=False)
    version = Column(String(40), nullable=False)
    artifact_path = Column(String(500), nullable=False)
    dataset_version = Column(String(80), nullable=False)
    hyperparameters = Column(JSON, nullable=True)
    is_active = Column(Boolean, default=True, nullable=False)
    trained_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


# 18. model_evaluations
class ModelEvaluation(Base):
    __tablename__ = "model_evaluations"

    id = Column(Integer, primary_key=True, index=True)
    model_id = Column(Integer, ForeignKey("model_registry.id", ondelete="CASCADE"), nullable=False, index=True)
    evaluated_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    split_name = Column(String(40), nullable=False)
    metrics_json = Column(JSON, nullable=False)
    data_status = Column(String(30), nullable=False)


# 19. data_sources
class DataSource(Base):
    __tablename__ = "data_sources"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), unique=True, nullable=False)
    source_type = Column(String(50), nullable=False)
    endpoint_url = Column(String(500), nullable=True)
    status = Column(String(30), nullable=False)
    requires_credentials = Column(Boolean, default=False, nullable=False)
    last_checked_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    last_success_at = Column(DateTime(timezone=True), nullable=True)
    quality_score = Column(Float, default=1.0, nullable=False)
    notes = Column(Text, nullable=True)


# 20. ingestion_logs
class IngestionLog(Base):
    __tablename__ = "ingestion_logs"

    id = Column(Integer, primary_key=True, index=True)
    source_id = Column(Integer, ForeignKey("data_sources.id", ondelete="CASCADE"), nullable=False, index=True)
    started_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    finished_at = Column(DateTime(timezone=True), nullable=True)
    status = Column(String(30), nullable=False)
    records_ingested = Column(Integer, default=0, nullable=False)
    error_message = Column(Text, nullable=True)


# 21. user_alerts
class UserAlert(Base):
    __tablename__ = "user_alerts"

    id = Column(Integer, primary_key=True, index=True)
    plant_id = Column(Integer, ForeignKey("solar_plants.id", ondelete="CASCADE"), nullable=True, index=True)
    severity = Column(String(20), nullable=False)
    category = Column(String(50), nullable=False)
    title = Column(String(200), nullable=False)
    message = Column(Text, nullable=False)
    is_acknowledged = Column(Boolean, default=False, nullable=False)
    data_status = Column(String(30), default="ESTIMATED", nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


# 22. reports
class Report(Base):
    __tablename__ = "reports"

    id = Column(Integer, primary_key=True, index=True)
    plant_id = Column(Integer, ForeignKey("solar_plants.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(255), nullable=False)
    report_format = Column(String(20), nullable=False)
    file_path = Column(String(500), nullable=False)
    data_status = Column(String(30), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

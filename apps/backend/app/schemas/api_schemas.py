from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class UserRegister(BaseModel):
    email: str
    full_name: str
    password: str = Field(min_length=6)


class UserLogin(BaseModel):
    email: str
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: Dict[str, Any]


class PlantCreate(BaseModel):
    name: str
    region: str
    state: str
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    installed_capacity_mw: float = Field(gt=0)
    available_capacity_mw: float = Field(gt=0)
    panel_technology: str = "Mono-PERC Bifacial"
    panel_tilt_deg: float = 23.5
    panel_azimuth_deg: float = 180.0
    panel_efficiency: float = 0.212
    inverter_capacity_mw: Optional[float] = None
    grid_substation: str = "220kV Pooling Substation"


class PlantUpdate(BaseModel):
    name: Optional[str] = None
    available_capacity_mw: Optional[float] = None
    status: Optional[str] = None
    panel_tilt_deg: Optional[float] = None
    panel_technology: Optional[str] = None


class CloudForecastRequest(BaseModel):
    plant_id: int
    shift_x: int = 10
    shift_y: int = 4


class GenerationForecastRequest(BaseModel):
    plant_id: int
    use_live_weather: bool = True
    what_if_cloud_cover_pct: Optional[float] = Field(default=None, ge=0, le=100)


class PenaltyRuleCreate(BaseModel):
    name: str
    jurisdiction: str
    tolerance_band_pct: float = Field(ge=0, le=50)
    under_injection_rate_inr_mwh: float = Field(ge=0)
    over_injection_rate_inr_mwh: float = Field(ge=0)
    acp_reference_inr_mwh: float = Field(ge=0)
    gate_closure_blocks: int = Field(default=4, ge=0, le=16)
    max_daily_revisions: int = Field(default=16, ge=0, le=96)
    notes: Optional[str] = None


class OptimizationRequest(BaseModel):
    plant_id: int
    rule_id: Optional[int] = None
    risk_preference: str = "BALANCED"
    original_commitments_mw: Optional[List[float]] = None
    remaining_revisions: int = Field(default=16, ge=0, le=96)
    respect_gate_closure: bool = True
    what_if_cloud_cover_pct: Optional[float] = Field(default=None, ge=0, le=100)


class BacktestRequest(BaseModel):
    plant_id: int
    rule_id: Optional[int] = None
    risk_preference: str = "BALANCED"
    max_intervals: int = Field(default=96, ge=24, le=480)


class ReportGenerateRequest(BaseModel):
    plant_id: int
    report_format: str = "pdf"
    risk_preference: str = "BALANCED"

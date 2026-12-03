from datetime import datetime, timezone
from enum import Enum
from typing import Optional
from pydantic import BaseModel


class DataStatus(str, Enum):
    LIVE = "LIVE"
    HISTORICAL = "HISTORICAL"
    SIMULATED = "SIMULATED"
    ESTIMATED = "ESTIMATED"
    FORECAST = "FORECAST"
    UNAVAILABLE = "UNAVAILABLE"


class ProvenanceMeta(BaseModel):
    source_name: str
    source_type: str
    status: DataStatus
    observation_time: datetime
    retrieval_time: datetime
    processing_status: str = "VERIFIED"
    quality_score: float = 1.0
    notes: Optional[str] = None


def now_utc() -> datetime:
    return datetime.now(timezone.utc)

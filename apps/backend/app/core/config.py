from pathlib import Path
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "SolarCast AI"
    APP_ENV: str = "development"
    DEBUG: bool = True
    SECRET_KEY: str = "solarcast-dev-secret-key-change-in-production-32chars"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"

    DATABASE_URL: str = "sqlite:///./solarcast.db"

    # Satellite & Weather Sources
    MOSDAC_USERNAME: str = ""
    MOSDAC_PASSWORD: str = ""
    MOSDAC_API_TOKEN: str = ""
    MOSDAC_BASE_URL: str = "https://mosdac.gov.in/api"

    NASA_GIBS_WMTS_URL: str = "https://gibs.earthdata.nasa.gov/wmts/epsg4326/best"
    OPEN_METEO_BASE_URL: str = "https://api.open-meteo.com/v1"
    OPEN_METEO_API_KEY: str = ""

    CDSAPI_URL: str = "https://cds.climate.copernicus.eu/api"
    CDSAPI_KEY: str = ""

    # Storage
    UPLOAD_DIR: str = "./storage/uploads"
    MAX_UPLOAD_SIZE_MB: int = 25
    SATELLITE_CACHE_DIR: str = "./storage/satellite_cache"
    REPORTS_DIR: str = "./storage/reports"

    @property
    def cors_origins_list(self) -> List[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

    @property
    def is_mosdac_configured(self) -> bool:
        return bool(self.MOSDAC_API_TOKEN or (self.MOSDAC_USERNAME and self.MOSDAC_PASSWORD))

    def ensure_directories(self) -> None:
        for d in (self.UPLOAD_DIR, self.SATELLITE_CACHE_DIR, self.REPORTS_DIR):
            Path(d).mkdir(parents=True, exist_ok=True)


settings = Settings()
settings.ensure_directories()

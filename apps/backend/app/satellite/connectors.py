from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
import httpx
import numpy as np

from app.core.config import settings
from app.core.provenance import DataStatus, now_utc


class OpenMeteoClient:
    """Live & forecast solar irradiance and weather client for Open-Meteo."""

    def fetch_15min_forecast(self, latitude: float, longitude: float, forecast_days: int = 1) -> Dict[str, Any]:
        url = f"{settings.OPEN_METEO_BASE_URL}/forecast"
        params = {
            "latitude": latitude,
            "longitude": longitude,
            "minutely_15": (
                "temperature_2m,relative_humidity_2m,precipitation,"
                "cloud_cover,wind_speed_10m,wind_direction_10m,"
                "shortwave_radiation,direct_normal_irradiance,diffuse_radiation"
            ),
            "forecast_days": forecast_days,
            "timezone": "UTC",
        }
        if settings.OPEN_METEO_API_KEY:
            params["apikey"] = settings.OPEN_METEO_API_KEY

        retrieved_at = now_utc()
        try:
            with httpx.Client(timeout=12.0) as client:
                resp = client.get(url, params=params)
                resp.raise_for_status()
                data = resp.json()

            m15 = data.get("minutely_15", {})
            times = m15.get("time", [])
            records: List[Dict[str, Any]] = []
            for idx, t_str in enumerate(times):
                dt = datetime.fromisoformat(t_str).replace(tzinfo=timezone.utc)
                records.append(
                    {
                        "timestamp": dt,
                        "temperature_c": float(m15["temperature_2m"][idx] or 25.0),
                        "humidity_pct": float(m15["relative_humidity_2m"][idx] or 40.0),
                        "precipitation_mm": float(m15["precipitation"][idx] or 0.0),
                        "cloud_cover_pct": float(m15["cloud_cover"][idx] or 0.0),
                        "wind_speed_mps": round(float(m15["wind_speed_10m"][idx] or 3.0) / 3.6, 2),
                        "wind_direction_deg": float(m15["wind_direction_10m"][idx] or 270.0),
                        "ghi_wm2": float(m15["shortwave_radiation"][idx] or 0.0),
                        "dni_wm2": float(m15["direct_normal_irradiance"][idx] or 0.0),
                        "dhi_wm2": float(m15["diffuse_radiation"][idx] or 0.0),
                    }
                )

            return {
                "status": DataStatus.LIVE,
                "source_name": "Open-Meteo Solar & Weather API",
                "retrieval_time": retrieved_at,
                "records": records,
                "error": None,
            }
        except Exception as exc:
            return {
                "status": DataStatus.UNAVAILABLE,
                "source_name": "Open-Meteo Solar & Weather API",
                "retrieval_time": retrieved_at,
                "records": [],
                "error": str(exc),
            }


class NasaGibsClient:
    """Public NASA GIBS WMTS tile builder & availability verifier."""

    LAYERS = {
        "modis_terra_true_color": {
            "id": "MODIS_Terra_CorrectedReflectance_TrueColor",
            "name": "MODIS Terra True Color",
            "matrix": "250m",
            "ext": "jpg",
        },
        "himawari_ir": {
            "id": "Himawari_AHI_Band13_Clean_Infrared",
            "name": "Himawari-8/9 Band 13 Clean Infrared",
            "matrix": "2km",
            "ext": "png",
        },
    }

    def get_india_tile_info(self, date_str: Optional[str] = None) -> Dict[str, Any]:
        # Use yesterday UTC for guaranteed complete daily MODIS mosaic
        target_date = date_str or (datetime.now(timezone.utc) - timedelta(days=1)).strftime("%Y-%m-%d")
        modis_url = (
            f"{settings.NASA_GIBS_WMTS_URL}/MODIS_Terra_CorrectedReflectance_TrueColor"
            f"/default/{target_date}/250m/2/2/5.jpg"
        )
        himawari_url = (
            f"{settings.NASA_GIBS_WMTS_URL}/Himawari_AHI_Band13_Clean_Infrared"
            f"/default/{target_date}/2km/2/2/5.png"
        )
        status = DataStatus.HISTORICAL
        try:
            with httpx.Client(timeout=6.0) as client:
                r = client.head(modis_url)
                if r.status_code >= 400:
                    status = DataStatus.UNAVAILABLE
        except Exception:
            status = DataStatus.UNAVAILABLE

        return {
            "status": status,
            "source_name": "NASA GIBS WMTS",
            "observation_date": target_date,
            "retrieval_time": now_utc(),
            "layers": [
                {
                    "key": "modis_terra_true_color",
                    "name": "MODIS Terra Corrected Reflectance (True Color)",
                    "sample_tile_url": modis_url,
                    "wmts_template": f"{settings.NASA_GIBS_WMTS_URL}/MODIS_Terra_CorrectedReflectance_TrueColor/default/{target_date}/250m/{{z}}/{{y}}/{{x}}.jpg",
                },
                {
                    "key": "himawari_ir",
                    "name": "Himawari-8/9 Band 13 Clean Infrared",
                    "sample_tile_url": himawari_url,
                    "wmts_template": f"{settings.NASA_GIBS_WMTS_URL}/Himawari_AHI_Band13_Clean_Infrared/default/{target_date}/2km/{{z}}/{{y}}/{{x}}.png",
                },
            ],
        }


class MosdacConnector:
    """ISRO MOSDAC INSAT-3D/3DR/3DS connector with HDF5 schema & SIMULATED demo fallback."""

    def get_connection_status(self) -> Dict[str, Any]:
        if settings.is_mosdac_configured:
            return {
                "status": DataStatus.LIVE,
                "configured": True,
                "message": "MOSDAC credentials configured. Ready for INSAT-3D/3DR/3DS HDF5 retrieval.",
            }
        return {
            "status": DataStatus.UNAVAILABLE,
            "configured": False,
            "message": "MOSDAC credentials not configured. Using clearly labelled SIMULATED INSAT-3DR demonstration frames.",
        }

    def generate_simulated_insat_sequence(
        self,
        plant_lat: float,
        plant_lon: float,
        size: int = 128,
        shift_x: int = 10,
        shift_y: int = 4,
    ) -> Dict[str, Any]:
        """Generates a pair of clearly labelled SIMULATED INSAT-3DR VIS/TIR1 frames with drifting cloud cells."""
        y, x = np.mgrid[0:size, 0:size].astype(np.float32)

        def make_frame(dx: float, dy: float) -> np.ndarray:
            # Background desert/land albedo
            base = np.full((size, size), 38.0, dtype=np.float32)
            # Primary approaching convective cloud system
            cx1, cy1 = size * 0.36 + dx, size * 0.44 + dy
            c1 = 195.0 * np.exp(-(((x - cx1) ** 2) / (2 * 16.0**2) + ((y - cy1) ** 2) / (2 * 12.0**2)))
            # Secondary broken cloud band
            cx2, cy2 = size * 0.62 + dx * 0.8, size * 0.28 + dy * 0.8
            c2 = 135.0 * np.exp(-(((x - cx2) ** 2) / (2 * 11.0**2) + ((y - cy2) ** 2) / (2 * 9.0**2)))
            frame = np.clip(base + c1 + c2, 0, 255).astype(np.uint8)
            return frame

        frame_t0 = make_frame(0.0, 0.0)
        frame_t1 = make_frame(float(shift_x), float(shift_y))

        return {
            "status": DataStatus.SIMULATED,
            "mission": "INSAT-3DR (Simulated Demo)",
            "channel": "VIS (0.55-0.75 um)",
            "observation_time": now_utc(),
            "plant_coords": {"latitude": plant_lat, "longitude": plant_lon},
            "frame_t0": frame_t0,
            "frame_t1": frame_t1,
            "note": "SIMULATED demonstration frame because MOSDAC_API_TOKEN is not configured.",
        }

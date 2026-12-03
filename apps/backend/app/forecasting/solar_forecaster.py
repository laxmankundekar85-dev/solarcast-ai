from datetime import datetime, timedelta, timezone
import math
from pathlib import Path
from typing import Any, Dict, List, Optional
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
import xgboost as xgb

from app.core.provenance import DataStatus, now_utc


def estimate_solar_geometry(lat_deg: float, lon_deg: float, dt_utc: datetime) -> Dict[str, float]:
    """Computes solar elevation angle (deg) and clear-sky GHI (W/m2) using astronomical geometry."""
    day_of_year = dt_utc.timetuple().tm_yday
    # Equation of time & solar declination
    b = 2.0 * math.pi * (day_of_year - 81) / 364.0
    eot_min = 9.87 * math.sin(2 * b) - 7.53 * math.cos(b) - 1.5 * math.sin(b)
    decl_rad = math.radians(23.45 * math.sin(math.radians(360.0 * (284 + day_of_year) / 365.0)))

    solar_time_hours = (dt_utc.hour + dt_utc.minute / 60.0) + (lon_deg / 15.0) + (eot_min / 60.0)
    hour_angle_rad = math.radians(15.0 * (solar_time_hours - 12.0))
    lat_rad = math.radians(lat_deg)

    sin_elev = math.sin(lat_rad) * math.sin(decl_rad) + math.cos(lat_rad) * math.cos(decl_rad) * math.cos(hour_angle_rad)
    sin_elev = max(-1.0, min(1.0, sin_elev))
    elev_deg = math.degrees(math.asin(sin_elev))

    if elev_deg <= 0:
        clear_ghi = 0.0
    else:
        # Haurwitz clear-sky GHI approximation
        clear_ghi = 1098.0 * sin_elev * math.exp(-0.057 / max(0.05, sin_elev))

    return {
        "solar_elevation_deg": round(elev_deg, 2),
        "clear_sky_ghi_wm2": round(max(0.0, clear_ghi), 2),
    }


class SolarPowerForecaster:
    """
    Modular AI solar forecasting engine combining:
    - XGBoost Regressor (primary)
    - Random Forest Regressor (baseline comparison)
    Trained chronologically on plant generation + irradiance/weather features.
    """

    FEATURE_COLS = [
        "clear_sky_ghi",
        "solar_elevation",
        "cloud_cover_pct",
        "temperature_c",
        "wind_speed_mps",
        "hour_sin",
        "hour_cos",
        "lag_power_1",
        "lag_power_4",
    ]

    def build_features_from_history(
        self,
        records: List[Dict[str, Any]],
        lat: float,
        lon: float,
        capacity_mw: float,
    ) -> pd.DataFrame:
        rows = []
        sorted_recs = sorted(records, key=lambda r: r["timestamp"])
        for idx, rec in enumerate(sorted_recs):
            ts: datetime = rec["timestamp"]
            if ts.tzinfo is None:
                ts = ts.replace(tzinfo=timezone.utc)
            geom = estimate_solar_geometry(lat, lon, ts)
            ist_hour = ((ts.hour + ts.minute / 60.0) + 5.5) % 24.0
            power = float(rec["actual_power_mw"])
            # Estimate cloud cover from clear-sky ratio if weather observation not joined
            if geom["clear_sky_ghi_wm2"] > 40:
                ratio = min(1.0, power / max(0.1, capacity_mw * 0.85 * (geom["clear_sky_ghi_wm2"] / 950.0)))
                est_cloud = max(0.0, min(100.0, (1.0 - ratio) * 100.0))
            else:
                est_cloud = 20.0

            lag1 = float(sorted_recs[idx - 1]["actual_power_mw"]) if idx >= 1 else power
            lag4 = float(sorted_recs[idx - 4]["actual_power_mw"]) if idx >= 4 else power

            rows.append(
                {
                    "timestamp": ts,
                    "clear_sky_ghi": geom["clear_sky_ghi_wm2"],
                    "solar_elevation": geom["solar_elevation_deg"],
                    "cloud_cover_pct": float(rec.get("cloud_cover_pct", est_cloud)),
                    "temperature_c": float(rec.get("temperature_c", 28.0 + 6.0 * math.sin(math.pi * max(0.0, ist_hour - 6.0) / 12.0))),
                    "wind_speed_mps": float(rec.get("wind_speed_mps", 3.5)),
                    "hour_sin": math.sin(2 * math.pi * ist_hour / 24.0),
                    "hour_cos": math.cos(2 * math.pi * ist_hour / 24.0),
                    "lag_power_1": lag1,
                    "lag_power_4": lag4,
                    "target_power_mw": power,
                }
            )
        return pd.DataFrame(rows)

    def train_and_evaluate(
        self,
        df: pd.DataFrame,
        capacity_mw: float,
    ) -> Dict[str, Any]:
        """Chronological 80/20 split training & evaluation (zero future leakage)."""
        if len(df) < 40:
            raise ValueError("Insufficient historical rows (need >= 40) to train forecasting models.")

        split_idx = int(len(df) * 0.8)
        train_df = df.iloc[:split_idx]
        test_df = df.iloc[split_idx:]

        X_train = train_df[self.FEATURE_COLS].values
        y_train = train_df["target_power_mw"].values
        X_test = test_df[self.FEATURE_COLS].values
        y_test = test_df["target_power_mw"].values

        xgb_model = xgb.XGBRegressor(
            n_estimators=120,
            max_depth=4,
            learning_rate=0.07,
            subsample=0.85,
            random_state=42,
            n_jobs=2,
        )
        xgb_model.fit(X_train, y_train)
        xgb_pred = np.clip(xgb_model.predict(X_test), 0.0, capacity_mw)

        rf_model = RandomForestRegressor(n_estimators=80, max_depth=8, random_state=42, n_jobs=2)
        rf_model.fit(X_train, y_train)
        rf_pred = np.clip(rf_model.predict(X_test), 0.0, capacity_mw)

        def calc_metrics(y_true: np.ndarray, y_hat: np.ndarray) -> Dict[str, float]:
            mae = float(mean_absolute_error(y_true, y_hat))
            rmse = float(math.sqrt(mean_squared_error(y_true, y_hat)))
            r2 = float(r2_score(y_true, y_hat)) if np.var(y_true) > 1e-6 else 0.0
            bias = float(np.mean(y_hat - y_true))
            nmae_pct = (mae / max(1.0, capacity_mw)) * 100.0
            return {
                "mae_mw": round(mae, 3),
                "rmse_mw": round(rmse, 3),
                "r2": round(r2, 4),
                "bias_mw": round(bias, 3),
                "nmae_pct": round(nmae_pct, 2),
            }

        xgb_metrics = calc_metrics(y_test, xgb_pred)
        rf_metrics = calc_metrics(y_test, rf_pred)

        # Residual std for prediction intervals
        residual_std = float(np.std(y_test - xgb_pred))
        importances = {
            col: round(float(imp), 4)
            for col, imp in sorted(
                zip(self.FEATURE_COLS, xgb_model.feature_importances_),
                key=lambda x: x[1],
                reverse=True,
            )
        }

        return {
            "xgb_model": xgb_model,
            "rf_model": rf_model,
            "residual_std_mw": max(0.5, residual_std),
            "metrics": {
                "xgboost": xgb_metrics,
                "random_forest": rf_metrics,
                "split": f"Chronological 80/20 ({len(train_df)} train / {len(test_df)} test)",
            },
            "feature_importance": importances,
        }

    def forecast_next_8_intervals(
        self,
        plant: Dict[str, Any],
        history_records: List[Dict[str, Any]],
        weather_records: List[Dict[str, Any]],
        cloud_horizons: Optional[List[Dict[str, Any]]] = None,
        start_time: Optional[datetime] = None,
    ) -> Dict[str, Any]:
        """Generates 8 upcoming 15-minute intervals (2-hour horizon) with P10/P50/P90 bounds."""
        capacity_mw = float(plant["available_capacity_mw"])
        lat = float(plant["latitude"])
        lon = float(plant["longitude"])

        df = self.build_features_from_history(history_records, lat, lon, capacity_mw)
        trained = self.train_and_evaluate(df, capacity_mw)
        xgb_model = trained["xgb_model"]
        residual_std = trained["residual_std_mw"]

        base_time = start_time or now_utc().replace(second=0, microsecond=0)
        base_time = base_time - timedelta(minutes=base_time.minute % 15) + timedelta(minutes=15)

        last_power = float(df["target_power_mw"].iloc[-1])
        lag4_power = float(df["target_power_mw"].iloc[-4]) if len(df) >= 4 else last_power

        intervals: List[Dict[str, Any]] = []
        cloud_trend_list = []

        for step in range(8):
            t_start = base_time + timedelta(minutes=15 * step)
            t_end = t_start + timedelta(minutes=15)
            hz_min = (step + 1) * 15
            geom = estimate_solar_geometry(lat, lon, t_start)

            # Match weather record closest to t_start if available
            w_match = None
            if weather_records:
                w_match = min(
                    weather_records,
                    key=lambda w: abs((w["timestamp"] - t_start).total_seconds()),
                )
                if abs((w_match["timestamp"] - t_start).total_seconds()) > 3600:
                    w_match = None

            cloud_pct = float(w_match["cloud_cover_pct"]) if w_match else 25.0
            # Blend in optical flow cloud nowcast if provided
            if cloud_horizons:
                nearest_ch = min(cloud_horizons, key=lambda c: abs(c["horizon_minutes"] - hz_min))
                cloud_pct = round(0.6 * float(nearest_ch["predicted_cloud_cover_pct"]) + 0.4 * cloud_pct, 2)

            temp_c = float(w_match["temperature_c"]) if w_match else 30.0
            wind_mps = float(w_match["wind_speed_mps"]) if w_match else 3.5
            ghi_est = (
                float(w_match["ghi_wm2"])
                if (w_match and w_match.get("ghi_wm2") is not None)
                else geom["clear_sky_ghi_wm2"] * (1.0 - 0.72 * (cloud_pct / 100.0))
            )

            ist_hour = ((t_start.hour + t_start.minute / 60.0) + 5.5) % 24.0
            x_row = np.array(
                [
                    [
                        geom["clear_sky_ghi_wm2"],
                        geom["solar_elevation_deg"],
                        cloud_pct,
                        temp_c,
                        wind_mps,
                        math.sin(2 * math.pi * ist_hour / 24.0),
                        math.cos(2 * math.pi * ist_hour / 24.0),
                        last_power,
                        lag4_power,
                    ]
                ]
            )

            ml_pred = float(xgb_model.predict(x_row)[0])
            # Physics-guided irradiance constraint when daytime GHI is known
            phys_pred = capacity_mw * min(1.0, max(0.0, ghi_est / 980.0)) * (1.0 - 0.0035 * max(0.0, temp_c - 25.0))
            if geom["solar_elevation_deg"] <= 0:
                pred_mw = 0.0
            else:
                pred_mw = max(0.0, min(capacity_mw, 0.55 * ml_pred + 0.45 * phys_pred))

            horizon_unc = residual_std * (1.0 + 0.08 * step) * (1.0 + 0.4 * (cloud_pct / 100.0))
            lower_mw = max(0.0, round(pred_mw - 1.28 * horizon_unc, 3))
            upper_mw = min(capacity_mw, round(pred_mw + 1.28 * horizon_unc, 3))
            pred_mw = round(pred_mw, 3)
            energy_mwh = round(pred_mw * 0.25, 4)
            conf = round(max(0.52, 0.93 - step * 0.035 - (cloud_pct / 400.0)), 3)

            intervals.append(
                {
                    "interval_index": step + 1,
                    "interval_start": t_start,
                    "interval_end": t_end,
                    "predicted_power_mw": pred_mw,
                    "predicted_energy_mwh": energy_mwh,
                    "lower_bound_mw": lower_mw,
                    "upper_bound_mw": upper_mw,
                    "expected_ghi_wm2": round(max(0.0, ghi_est), 1),
                    "expected_cloud_cover_pct": round(cloud_pct, 1),
                    "confidence": conf,
                }
            )
            cloud_trend_list.append(cloud_pct)
            lag4_power = last_power
            last_power = pred_mw

        # Grounded AI explanation
        if len(cloud_trend_list) >= 2 and cloud_trend_list[-1] - cloud_trend_list[0] > 8.0:
            explanation = (
                f"Forecasted generation decreases across the 2-hour window as cloud cover is projected "
                f"to rise from {cloud_trend_list[0]:.0f}% to {cloud_trend_list[-1]:.0f}%."
            )
        elif max(i["expected_ghi_wm2"] for i in intervals) < 10.0:
            explanation = "Solar elevation is below the horizon during the upcoming 2-hour window; generation is near 0 MW."
        else:
            avg_cf = (sum(i["predicted_power_mw"] for i in intervals) / 8.0) / max(0.1, capacity_mw) * 100.0
            explanation = (
                f"Average predicted plant capacity factor is {avg_cf:.1f}% over the next 8 intervals "
                f"based on solar geometry, irradiance, and cloud cover inputs."
            )

        return {
            "model_name": "XGBoost + Physics-Guided Irradiance Ensemble",
            "model_version": "1.0.0",
            "overall_confidence": round(sum(i["confidence"] for i in intervals) / 8.0, 3),
            "explanation_text": explanation,
            "feature_importance": trained["feature_importance"],
            "evaluation_metrics": trained["metrics"],
            "intervals": intervals,
            "data_status": DataStatus.FORECAST,
            "issued_at": now_utc(),
        }

import math
from typing import Any, Dict, List
import numpy as np
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score

from app.core.provenance import DataStatus
from app.forecasting.solar_forecaster import estimate_solar_geometry
from app.optimization.penalty_optimizer import calculate_interval_penalty_inr, optimize_commitments_cvar


def run_zero_leakage_backtest(
    plant: Dict[str, Any],
    generation_records: List[Dict[str, Any]],
    commitments_map: Dict[str, float],
    rule: Dict[str, Any],
    risk_preference: str = "BALANCED",
    max_intervals: int = 96,
) -> Dict[str, Any]:
    """
    Reconstructs chronological historical forecasts without future-data leakage.
    At step t, only information available strictly before t is used to predict and optimize.
    """
    sorted_recs = sorted(generation_records, key=lambda r: r["timestamp"])
    if len(sorted_recs) < 20:
        raise ValueError("Need at least 20 historical intervals for backtesting.")

    eval_slice = sorted_recs[-min(max_intervals, len(sorted_recs) - 8) :]
    avc = float(plant["available_capacity_mw"])
    lat = float(plant["latitude"])
    lon = float(plant["longitude"])
    tol_pct = float(rule["tolerance_band_pct"])
    under_rate = float(rule["under_injection_rate_inr_mwh"])
    over_rate = float(rule["over_injection_rate_inr_mwh"])

    actuals: List[float] = []
    preds: List[float] = []
    timeline: List[Dict[str, Any]] = []
    orig_total_pen = 0.0
    opt_total_pen = 0.0
    high_risk_count = 0

    for idx, rec in enumerate(eval_slice):
        ts = rec["timestamp"]
        actual_mw = float(rec["actual_power_mw"])

        # Strict causal lookback: only records prior to ts
        past_idx = sorted_recs.index(rec)
        prev_1 = float(sorted_recs[past_idx - 1]["actual_power_mw"]) if past_idx >= 1 else actual_mw
        prev_2 = float(sorted_recs[past_idx - 2]["actual_power_mw"]) if past_idx >= 2 else prev_1

        geom = estimate_solar_geometry(lat, lon, ts)
        if geom["solar_elevation_deg"] <= 0:
            pred_mw = 0.0
            sigma = 0.2
        else:
            # Causal persistence + clear-sky trend blend (zero future leakage)
            clear_est = avc * 0.85 * min(1.0, geom["clear_sky_ghi_wm2"] / 950.0)
            recent_avg = 0.65 * prev_1 + 0.35 * prev_2
            pred_mw = max(0.0, min(avc, 0.72 * recent_avg + 0.28 * clear_est))
            sigma = max(0.6, abs(prev_1 - prev_2) * 0.9 + 0.04 * avc)

        iso_key = ts.isoformat()
        orig_comm = commitments_map.get(iso_key)
        if orig_comm is None:
            # Default day-ahead clear-sky commitment
            orig_comm = round(avc * 0.84 * min(1.0, geom["clear_sky_ghi_wm2"] / 950.0), 3) if geom["solar_elevation_deg"] > 0 else 0.0

        opt_res = optimize_commitments_cvar(
            intervals=[
                {
                    "interval_index": 1,
                    "interval_start": ts,
                    "interval_end": ts,
                    "predicted_power_mw": pred_mw,
                    "lower_bound_mw": max(0.0, pred_mw - 1.28 * sigma),
                    "upper_bound_mw": min(avc, pred_mw + 1.28 * sigma),
                }
            ],
            original_commitments_mw=[orig_comm],
            available_capacity_mw=avc,
            rule=rule,
            risk_preference=risk_preference,
            respect_gate_closure=False,  # Evaluated per historical block assuming intra-day revision window
            n_scenarios=200,
        )
        rec_comm = opt_res["intervals"][0]["recommended_commitment_mw"]

        orig_pen = calculate_interval_penalty_inr(actual_mw, orig_comm, avc, tol_pct, under_rate, over_rate)
        opt_pen = calculate_interval_penalty_inr(actual_mw, rec_comm, avc, tol_pct, under_rate, over_rate)
        if orig_pen > 0:
            high_risk_count += 1

        orig_total_pen += orig_pen
        opt_total_pen += opt_pen
        actuals.append(actual_mw)
        preds.append(pred_mw)

        timeline.append(
            {
                "timestamp": iso_key,
                "actual_mw": round(actual_mw, 3),
                "predicted_mw": round(pred_mw, 3),
                "original_commitment_mw": round(orig_comm, 3),
                "recommended_commitment_mw": round(rec_comm, 3),
                "original_penalty_inr": round(orig_pen, 2),
                "optimized_penalty_inr": round(opt_pen, 2),
            }
        )

    y_true = np.array(actuals)
    y_hat = np.array(preds)
    mae = float(mean_absolute_error(y_true, y_hat))
    rmse = float(math.sqrt(mean_squared_error(y_true, y_hat)))
    r2 = float(r2_score(y_true, y_hat)) if np.var(y_true) > 1e-6 else 0.0
    savings = orig_total_pen - opt_total_pen
    savings_pct = (savings / orig_total_pen * 100.0) if orig_total_pen > 0.01 else 0.0

    data_status = DataStatus.SIMULATED if plant.get("data_status") == "SIMULATED" else DataStatus.HISTORICAL

    return {
        "mae_mw": round(mae, 3),
        "rmse_mw": round(rmse, 3),
        "r2_score": round(r2, 4),
        "original_penalty_inr": round(orig_total_pen, 2),
        "optimized_penalty_inr": round(opt_total_pen, 2),
        "savings_inr": round(savings, 2),
        "savings_pct": round(savings_pct, 2),
        "high_risk_intervals": high_risk_count,
        "total_intervals": len(timeline),
        "timeline": timeline,
        "data_status": data_status,
    }

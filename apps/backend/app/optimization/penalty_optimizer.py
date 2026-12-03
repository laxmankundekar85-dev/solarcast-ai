from typing import Any, Dict, List
import numpy as np
from app.core.provenance import DataStatus


def calculate_interval_penalty_inr(
    actual_mw: float,
    committed_mw: float,
    available_capacity_mw: float,
    tolerance_band_pct: float,
    under_rate_inr_mwh: float,
    over_rate_inr_mwh: float,
) -> float:
    """
    Calculates DSM deviation penalty (INR) for a single 15-minute (0.25 h) block.
    Deviation (%) = |Actual - Committed| / AvC * 100.
    Only deviation beyond the permitted tolerance band is penalized.
    """
    avc = max(0.1, available_capacity_mw)
    diff_mw = actual_mw - committed_mw
    abs_err_pct = (abs(diff_mw) / avc) * 100.0
    if abs_err_pct <= tolerance_band_pct:
        return 0.0

    excess_mw = abs(diff_mw) - (tolerance_band_pct / 100.0) * avc
    excess_mwh = excess_mw * 0.25
    rate = under_rate_inr_mwh if diff_mw < 0 else over_rate_inr_mwh
    return float(max(0.0, excess_mwh * rate))


def optimize_commitments_cvar(
    intervals: List[Dict[str, Any]],
    original_commitments_mw: List[float],
    available_capacity_mw: float,
    rule: Dict[str, Any],
    risk_preference: str = "BALANCED",
    remaining_revisions: int = 16,
    respect_gate_closure: bool = True,
    n_scenarios: int = 400,
) -> Dict[str, Any]:
    """
    Scenario-based Monte Carlo + CVaR-95 commitment optimizer.
    Minimizes risk-adjusted expected financial penalty while respecting gate closure
    and remaining intra-day schedule revision limits.
    """
    rng = np.random.default_rng(12345)
    tol_pct = float(rule["tolerance_band_pct"])
    under_rate = float(rule["under_injection_rate_inr_mwh"])
    over_rate = float(rule["over_injection_rate_inr_mwh"])
    gate_blocks = int(rule.get("gate_closure_blocks", 4))

    pref = risk_preference.upper()
    if pref == "CONSERVATIVE":
        w_exp, w_cvar = 0.35, 0.65
    elif pref == "AGGRESSIVE":
        w_exp, w_cvar = 1.0, 0.0
    else:
        pref = "BALANCED"
        w_exp, w_cvar = 0.70, 0.30

    tol_mw = (tol_pct / 100.0) * available_capacity_mw
    results_intervals: List[Dict[str, Any]] = []
    total_orig_penalty = 0.0
    total_opt_penalty = 0.0
    total_cvar_95 = 0.0

    for idx, iv in enumerate(intervals):
        pred_mw = float(iv["predicted_power_mw"])
        lower_mw = float(iv["lower_bound_mw"])
        upper_mw = float(iv["upper_bound_mw"])
        orig_mw = float(original_commitments_mw[idx]) if idx < len(original_commitments_mw) else pred_mw

        sigma = max(0.15, (upper_mw - lower_mw) / 2.56)
        scenarios = np.clip(rng.normal(pred_mw, sigma, size=n_scenarios), 0.0, available_capacity_mw)

        def eval_candidate(c_mw: float) -> Dict[str, float]:
            diffs = scenarios - c_mw
            excess_mw = np.maximum(0.0, np.abs(diffs) - tol_mw)
            rates = np.where(diffs < 0.0, under_rate, over_rate)
            penalties = excess_mw * 0.25 * rates
            exp_pen = float(np.mean(penalties))
            sorted_pen = np.sort(penalties)
            tail_idx = max(1, int(0.95 * len(sorted_pen)))
            cvar_95 = float(np.mean(sorted_pen[tail_idx - 1 :]))
            prob_exceed = float(np.mean(np.abs(diffs) > tol_mw) * 100.0)
            best_case = float(np.min(penalties))
            worst_case = float(np.max(penalties))
            return {
                "expected_penalty": exp_pen,
                "cvar_95": cvar_95,
                "prob_exceed_pct": prob_exceed,
                "best_case": best_case,
                "worst_case": worst_case,
                "objective": w_exp * exp_pen + w_cvar * cvar_95,
            }

        orig_eval = eval_candidate(orig_mw)
        block_num = idx + 1
        revision_allowed = (not respect_gate_closure or block_num > gate_blocks) and (remaining_revisions > 0)

        if not revision_allowed:
            best_c = orig_mw
            best_eval = orig_eval
            lock_reason = (
                f"Locked inside {gate_blocks}-block gate closure window"
                if (respect_gate_closure and block_num <= gate_blocks)
                else "No daily revisions remaining"
            )
        else:
            # Grid search over plausible commitments around [lower_mw, max(upper_mw, orig_mw)]
            c_min = max(0.0, min(lower_mw, pred_mw) - 0.5)
            c_max = min(available_capacity_mw, max(upper_mw, orig_mw, pred_mw) + 0.5)
            candidates = np.linspace(c_min, c_max, 45)
            best_c = orig_mw
            best_eval = orig_eval
            for c in candidates:
                ev = eval_candidate(float(c))
                if ev["objective"] < best_eval["objective"]:
                    best_eval = ev
                    best_c = float(c)
            lock_reason = "Revision permitted"

        total_orig_penalty += orig_eval["expected_penalty"]
        total_opt_penalty += best_eval["expected_penalty"]
        total_cvar_95 += best_eval["cvar_95"]

        results_intervals.append(
            {
                "interval_index": block_num,
                "interval_start": iv["interval_start"].isoformat() if hasattr(iv["interval_start"], "isoformat") else str(iv["interval_start"]),
                "interval_end": iv["interval_end"].isoformat() if hasattr(iv["interval_end"], "isoformat") else str(iv["interval_end"]),
                "predicted_power_mw": round(pred_mw, 3),
                "original_commitment_mw": round(orig_mw, 3),
                "recommended_commitment_mw": round(best_c, 3),
                "expected_shortfall_mw": round(max(0.0, orig_mw - pred_mw), 3),
                "original_expected_penalty_inr": round(orig_eval["expected_penalty"], 2),
                "optimized_expected_penalty_inr": round(best_eval["expected_penalty"], 2),
                "original_risk_exceed_pct": round(orig_eval["prob_exceed_pct"], 1),
                "optimized_risk_exceed_pct": round(best_eval["prob_exceed_pct"], 1),
                "best_case_inr": round(best_eval["best_case"], 2),
                "worst_case_inr": round(best_eval["worst_case"], 2),
                "cvar_95_inr": round(best_eval["cvar_95"], 2),
                "revision_allowed": revision_allowed,
                "lock_reason": lock_reason,
            }
        )

    savings = max(0.0, total_orig_penalty - total_opt_penalty)
    savings_pct = (savings / total_orig_penalty * 100.0) if total_orig_penalty > 0.01 else 0.0

    return {
        "risk_preference": pref,
        "original_total_penalty_inr": round(total_orig_penalty, 2),
        "optimized_total_penalty_inr": round(total_opt_penalty, 2),
        "expected_savings_inr": round(savings, 2),
        "expected_savings_pct": round(savings_pct, 2),
        "cvar_95_inr": round(total_cvar_95, 2),
        "intervals": results_intervals,
        "data_status": DataStatus.ESTIMATED,
        "regulatory_note": (
            f"Evaluated under configurable rule '{rule['name']}' "
            f"(±{tol_pct}% tolerance of {available_capacity_mw} MW AvC, gate closure={gate_blocks} blocks). "
            "Verify applicable CERC/SERC/PPA terms before operational dispatch."
        ),
    }

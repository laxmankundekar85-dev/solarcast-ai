import React, { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Lock, ShieldCheck, Unlock } from "lucide-react";
import { useMissionStore } from "../store/useMissionStore";
import { api } from "../services/api";
import { OptimizationResponse, PenaltyRule } from "../types";
import { ProvenanceBadge } from "../components/ProvenanceBadge";

export const OptimizerPage: React.FC = () => {
  const { selectedPlantId } = useMissionStore();
  const [rules, setRules] = useState<PenaltyRule[]>([]);
  const [selectedRuleId, setSelectedRuleId] = useState<number | undefined>(undefined);
  const [riskPref, setRiskPref] = useState<"CONSERVATIVE" | "BALANCED" | "AGGRESSIVE">("BALANCED");
  const [respectGate, setRespectGate] = useState(true);
  const [whatIfCloud, setWhatIfCloud] = useState<number | null>(null);
  const [opt, setOpt] = useState<OptimizationResponse | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api.getPenaltyRules().then((r) => {
      setRules(r.rules || []);
      const def = r.rules?.find((x: PenaltyRule) => x.is_default) || r.rules?.[0];
      if (def) setSelectedRuleId(def.id);
    });
  }, []);

  const runOptimize = async () => {
    if (!selectedPlantId) return;
    setLoading(true);
    try {
      const res = await api.recommendCommitment({
        plant_id: selectedPlantId,
        rule_id: selectedRuleId,
        risk_preference: riskPref,
        respect_gate_closure: respectGate,
        what_if_cloud_cover_pct: whatIfCloud,
      });
      setOpt(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedPlantId && selectedRuleId) runOptimize();
  }, [selectedPlantId, selectedRuleId, riskPref, respectGate, whatIfCloud]);

  const chartData = (opt?.intervals || []).map((iv) => ({
    block: `B${iv.interval_index}`,
    original: iv.original_commitment_mw,
    predicted: iv.predicted_power_mw,
    recommended: iv.recommended_commitment_mw,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-[#172B43]">Smart Commitment &amp; Penalty Optimizer</h1>
          <p className="text-xs text-[#536579]">
            Monte Carlo (400 scenarios) + CVaR-95 optimization with configurable DSM rules and gate-closure constraints.
          </p>
        </div>
        <ProvenanceBadge status={opt?.data_status || "ESTIMATED"} label="Optimizer" />
      </div>

      <div className="glass-panel rounded-2xl p-4 grid sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
        <div>
          <label className="block text-[11px] text-[#536579] mb-1">Configurable Grid Penalty Rule</label>
          <select
            value={selectedRuleId || ""}
            onChange={(e) => setSelectedRuleId(Number(e.target.value))}
            className="w-full rounded-lg bg-[#F7F9FC] border border-[#D8E1EB] px-2.5 py-2 text-xs text-[#172B43]"
          >
            {rules.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name} (±{r.tolerance_band_pct}%)
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] text-[#536579] mb-1">Risk Preference</label>
          <div className="grid grid-cols-3 gap-1">
            {(["CONSERVATIVE", "BALANCED", "AGGRESSIVE"] as const).map((m) => (
              <button
                key={m}
                onClick={() => setRiskPref(m)}
                className={`py-2 rounded-lg text-[10px] font-mono border transition ${
                  riskPref === m
                    ? "bg-[#269B70]/15 border-[#269B70] text-[#269B70] font-bold"
                    : "bg-[#F7F9FC] border-[#D8E1EB] text-[#536579]"
                }`}
              >
                {m.slice(0, 4)}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-[11px] text-[#536579] mb-1">
            What-If Cloud Override: {whatIfCloud === null ? "Off (Live)" : `${whatIfCloud}% (Hypothetical)`}
          </label>
          <div className="flex items-center gap-2">
            <input
              type="range"
              min={0}
              max={100}
              value={whatIfCloud ?? 25}
              onChange={(e) => setWhatIfCloud(Number(e.target.value))}
              className="flex-1 accent-[#2878C7]"
            />
            {whatIfCloud !== null && (
              <button onClick={() => setWhatIfCloud(null)} className="text-[10px] text-[#20A69A] underline">
                Reset
              </button>
            )}
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs text-[#172B43] cursor-pointer pb-2">
          <input
            type="checkbox"
            checked={respectGate}
            onChange={(e) => setRespectGate(e.target.checked)}
            className="accent-[#269B70]"
          />
          Enforce Gate Closure (Blocks 1–4 Locked)
        </label>
      </div>

      {loading && <div className="text-xs font-mono text-[#269B70]">Running 400-scenario CVaR optimization...</div>}

      {opt && (
        <>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="glass-panel rounded-xl p-4">
              <div className="text-xs text-[#536579]">Original Expected Penalty</div>
              <div className="text-2xl font-display font-bold text-[#E5AD43] mt-1">
                ₹{opt.original_total_penalty_inr.toLocaleString("en-IN")}
              </div>
            </div>
            <div className="glass-panel-emerald rounded-xl p-4">
              <div className="text-xs text-[#536579]">Optimized Expected Penalty</div>
              <div className="text-2xl font-display font-bold text-[#269B70] mt-1">
                ₹{opt.optimized_total_penalty_inr.toLocaleString("en-IN")}
              </div>
            </div>
            <div className="glass-panel-emerald rounded-xl p-4">
              <div className="text-xs text-[#536579]">Expected Savings (2h)</div>
              <div className="text-2xl font-display font-bold text-[#269B70] mt-1">
                ₹{opt.expected_savings_inr.toLocaleString("en-IN")} ({opt.expected_savings_pct}%)
              </div>
            </div>
            <div className="glass-panel rounded-xl p-4">
              <div className="text-xs text-[#536579]">Downside Risk (CVaR-95)</div>
              <div className="text-2xl font-display font-bold text-[#2878C7] mt-1">
                ₹{opt.cvar_95_inr.toLocaleString("en-IN")}
              </div>
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-5">
            <h2 className="font-display font-semibold text-base mb-4 text-[#172B43]">
              Original vs. AI-Recommended Schedule (MW)
            </h2>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#D8E1EB" />
                  <XAxis dataKey="block" stroke="#536579" fontSize={11} />
                  <YAxis stroke="#536579" fontSize={11} />
                  <Tooltip contentStyle={{ backgroundColor: "#FFFFFF", color: "#172B43", borderColor: "#D8E1EB", borderRadius: 10, fontSize: 12 }} />
                  <Legend />
                  <Bar dataKey="original" fill="#D95C63" name="Original Schedule (MW)" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="predicted" fill="#2878C7" name="Predicted Output (MW)" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="recommended" fill="#269B70" name="Recommended Safe (MW)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-5 overflow-x-auto">
            <table className="w-full min-w-[680px] text-xs text-left">
              <thead className="text-[#536579] border-b border-[#D8E1EB]">
                <tr>
                  <th className="py-2 pr-3">Block</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Original (MW)</th>
                  <th className="py-2 pr-3">Predicted (MW)</th>
                  <th className="py-2 pr-3">Recommended (MW)</th>
                  <th className="py-2 pr-3">Orig Risk %</th>
                  <th className="py-2 pr-3">Opt Risk %</th>
                  <th className="py-2">Orig → Opt Penalty (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D8E1EB] font-mono">
                {opt.intervals.map((iv) => (
                  <tr key={iv.interval_index}>
                    <td className="py-2.5 pr-3 text-[#20A69A]">B{iv.interval_index}</td>
                    <td className="py-2.5 pr-3">
                      {iv.revision_allowed ? (
                        <span className="inline-flex items-center gap-1 text-[#269B70]">
                          <Unlock className="w-3 h-3" /> Open
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[#536579]" title={iv.lock_reason}>
                          <Lock className="w-3 h-3 text-[#E5AD43]" /> Gate Locked
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3">{iv.original_commitment_mw.toFixed(2)}</td>
                    <td className="py-2.5 pr-3 text-[#E5AD43]">{iv.predicted_power_mw.toFixed(2)}</td>
                    <td className="py-2.5 pr-3 text-[#269B70] font-bold">{iv.recommended_commitment_mw.toFixed(2)}</td>
                    <td className="py-2.5 pr-3 text-[#E5AD43]">{iv.original_risk_exceed_pct}%</td>
                    <td className="py-2.5 pr-3 text-[#269B70]">{iv.optimized_risk_exceed_pct}%</td>
                    <td className="py-2.5">
                      ₹{iv.original_expected_penalty_inr.toFixed(0)} →{" "}
                      <span className="text-[#269B70]">₹{iv.optimized_expected_penalty_inr.toFixed(0)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-3 text-[11px] text-[#536579] flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#269B70]" /> {opt.regulatory_note}
            </p>
          </div>
        </>
      )}
    </div>
  );
};

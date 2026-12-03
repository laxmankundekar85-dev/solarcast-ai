import React, { useEffect, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { History, Play } from "lucide-react";
import { useMissionStore } from "../store/useMissionStore";
import { api } from "../services/api";
import { ProvenanceBadge } from "../components/ProvenanceBadge";

export const BacktestingLabPage: React.FC = () => {
  const { selectedPlantId } = useMissionStore();
  const [intervals, setIntervals] = useState(96);
  const [riskPref, setRiskPref] = useState("BALANCED");
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const run = async () => {
    if (!selectedPlantId) return;
    setLoading(true);
    try {
      const res = await api.runBacktest({
        plant_id: selectedPlantId,
        risk_preference: riskPref,
        max_intervals: intervals,
      });
      setResult(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedPlantId) run();
  }, [selectedPlantId]);

  const timelineData = (result?.timeline || []).map((t: any, idx: number) => ({
    step: idx + 1,
    actual: t.actual_mw,
    predicted: t.predicted_mw,
    origComm: t.original_commitment_mw,
    recComm: t.recommended_commitment_mw,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold flex items-center gap-2 text-[#172B43]">
            <History className="w-6 h-6 text-[#2878C7]" /> Historical Backtesting Lab (Zero Leakage)
          </h1>
          <p className="text-xs text-[#536579]">
            Chronological causal replay using only past observations available at each 15-minute block.
          </p>
        </div>
        {result && <ProvenanceBadge status={result.data_status} />}
      </div>

      <div className="glass-panel rounded-2xl p-4 flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2 text-xs">
          <span className="text-[#536579]">Lookback Blocks:</span>
          <select
            value={intervals}
            onChange={(e) => setIntervals(Number(e.target.value))}
            className="rounded-lg bg-[#F7F9FC] border border-[#D8E1EB] px-2.5 py-1.5 text-[#172B43]"
          >
            <option value={48}>48 blocks (12 hours)</option>
            <option value={96}>96 blocks (24 hours)</option>
            <option value={192}>192 blocks (48 hours)</option>
          </select>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="text-[#536579]">Optimizer Mode:</span>
          <select
            value={riskPref}
            onChange={(e) => setRiskPref(e.target.value)}
            className="rounded-lg bg-[#F7F9FC] border border-[#D8E1EB] px-2.5 py-1.5 text-[#172B43]"
          >
            <option value="CONSERVATIVE">CONSERVATIVE</option>
            <option value="BALANCED">BALANCED</option>
            <option value="AGGRESSIVE">AGGRESSIVE</option>
          </select>
        </div>

        <button
          onClick={run}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2878C7] text-white text-xs font-semibold hover:bg-[#2878C7]/90 transition"
        >
          <Play className="w-3.5 h-3.5" /> {loading ? "Replaying..." : "Run Backtest"}
        </button>
      </div>

      {result && (
        <>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="glass-panel rounded-xl p-4">
              <div className="text-xs text-[#536579]">Forecast Accuracy</div>
              <div className="text-xl font-display font-bold text-[#20A69A] mt-1">
                MAE {result.mae_mw} MW
              </div>
              <div className="text-xs font-mono text-[#536579] mt-1">
                RMSE {result.rmse_mw} MW · R² {result.r2_score}
              </div>
            </div>
            <div className="glass-panel rounded-xl p-4">
              <div className="text-xs text-[#536579]">Original Penalty</div>
              <div className="text-xl font-display font-bold text-[#E5AD43] mt-1">
                ₹{result.original_penalty_inr.toLocaleString("en-IN")}
              </div>
            </div>
            <div className="glass-panel-emerald rounded-xl p-4">
              <div className="text-xs text-[#536579]">Optimized Penalty</div>
              <div className="text-xl font-display font-bold text-[#269B70] mt-1">
                ₹{result.optimized_penalty_inr.toLocaleString("en-IN")}
              </div>
            </div>
            <div className="glass-panel-emerald rounded-xl p-4">
              <div className="text-xs text-[#536579]">Backtest Net Savings</div>
              <div className="text-xl font-display font-bold text-[#269B70] mt-1">
                ₹{result.savings_inr.toLocaleString("en-IN")} ({result.savings_pct}%)
              </div>
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-5">
            <h2 className="font-display font-semibold text-base mb-4 text-[#172B43]">
              Historical Replay: Actual vs. Predicted vs. Commitments (MW)
            </h2>
            <div className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={timelineData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#D8E1EB" />
                  <XAxis dataKey="step" stroke="#536579" fontSize={11} />
                  <YAxis stroke="#536579" fontSize={11} />
                  <Tooltip contentStyle={{ backgroundColor: "#FFFFFF", color: "#172B43", borderColor: "#D8E1EB", borderRadius: 10, fontSize: 12 }} />
                  <Legend />
                  <Line type="monotone" dataKey="actual" stroke="#20A69A" strokeWidth={2.2} dot={false} name="Actual (MW)" />
                  <Line type="monotone" dataKey="predicted" stroke="#2878C7" strokeWidth={2} dot={false} name="Predicted (MW)" />
                  <Line type="monotone" dataKey="origComm" stroke="#D95C63" strokeDasharray="4 4" dot={false} name="Original Sched (MW)" />
                  <Line type="monotone" dataKey="recComm" stroke="#269B70" strokeWidth={2} dot={false} name="Recommended (MW)" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

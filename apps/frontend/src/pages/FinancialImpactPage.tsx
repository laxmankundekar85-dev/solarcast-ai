import React, { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useMissionStore } from "../store/useMissionStore";
import { api } from "../services/api";
import { ProvenanceBadge } from "../components/ProvenanceBadge";

export const FinancialImpactPage: React.FC = () => {
  const { selectedPlantId } = useMissionStore();
  const [impact, setImpact] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!selectedPlantId) return;
    setLoading(true);
    api
      .getFinancialImpact(selectedPlantId)
      .then(setImpact)
      .finally(() => setLoading(false));
  }, [selectedPlantId]);

  const compareData = impact
    ? [
        { label: "Without Optimization", penalty: impact.window_original_penalty_inr },
        { label: "With SolarCast AI", penalty: impact.window_optimized_penalty_inr },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-[#172B43]">Financial Impact Analyzer</h1>
          <p className="text-xs text-[#536579]">
            Evaluates DSM penalty exposure with vs. without commitment optimization over the backtest window.
          </p>
        </div>
        {impact && <ProvenanceBadge status={impact.data_status} />}
      </div>

      {loading && <div className="text-xs font-mono text-[#20A69A]">Calculating financial impact...</div>}

      {impact && (
        <>
          <div className="p-3.5 rounded-xl bg-[#F7F9FC] border border-[#E5AD43]/40 text-xs text-[#172B43]">
            <strong className="text-[#E5AD43]">Provenance Notice:</strong> {impact.note}
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="glass-panel rounded-xl p-4">
              <div className="text-xs text-[#536579]">24h Penalty (Original)</div>
              <div className="text-2xl font-display font-bold text-[#E5AD43] mt-1">
                ₹{impact.window_original_penalty_inr.toLocaleString("en-IN")}
              </div>
            </div>
            <div className="glass-panel-emerald rounded-xl p-4">
              <div className="text-xs text-[#536579]">24h Penalty (Optimized)</div>
              <div className="text-2xl font-display font-bold text-[#269B70] mt-1">
                ₹{impact.window_optimized_penalty_inr.toLocaleString("en-IN")}
              </div>
            </div>
            <div className="glass-panel-emerald rounded-xl p-4">
              <div className="text-xs text-[#536579]">Illustrative Monthly Savings</div>
              <div className="text-2xl font-display font-bold text-[#269B70] mt-1">
                ₹{impact.projected_monthly_savings_inr.toLocaleString("en-IN")}
              </div>
              <div className="text-xs font-mono text-[#536579] mt-1">{impact.savings_pct}% reduction</div>
            </div>
            <div className="glass-panel rounded-xl p-4">
              <div className="text-xs text-[#536579]">Illustrative Annual Projection</div>
              <div className="text-2xl font-display font-bold text-[#E5AD43] mt-1">
                ₹{impact.projected_annual_savings_inr.toLocaleString("en-IN")}
              </div>
              <div className="text-xs font-mono text-[#536579] mt-1">High-Risk Blocks: {impact.high_risk_intervals}</div>
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-5">
            <h2 className="font-display font-semibold text-base mb-4 text-[#172B43]">24-Hour Penalty Comparison (INR)</h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={compareData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#D8E1EB" />
                  <XAxis dataKey="label" stroke="#536579" fontSize={12} />
                  <YAxis stroke="#536579" fontSize={11} />
                  <Tooltip contentStyle={{ backgroundColor: "#FFFFFF", color: "#172B43", borderColor: "#D8E1EB", borderRadius: 10, fontSize: 12 }} />
                  <Bar dataKey="penalty" fill="#269B70" radius={[8, 8, 0, 0]} name="Penalty (INR)" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

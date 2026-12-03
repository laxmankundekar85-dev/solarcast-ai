import React, { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, ComposedChart, Line, Area, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useMissionStore } from "../store/useMissionStore";
import { api } from "../services/api";
import { GenerationForecastResponse } from "../types";
import { ProvenanceBadge } from "../components/ProvenanceBadge";

export const PowerForecastPage: React.FC = () => {
  const { selectedPlantId } = useMissionStore();
  const [forecast, setForecast] = useState<GenerationForecastResponse | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!selectedPlantId) return;
    setLoading(true);
    api
      .forecastGeneration(selectedPlantId, true)
      .then(setForecast)
      .finally(() => setLoading(false));
  }, [selectedPlantId]);

  const chartData = (forecast?.intervals || []).map((iv) => ({
    block: `B${iv.interval_index} (+${iv.interval_index * 15}m)`,
    powerMw: iv.predicted_power_mw,
    energyMwh: iv.predicted_energy_mwh,
    lowerMw: iv.lower_bound_mw,
    upperMw: iv.upper_bound_mw,
  }));

  const featData = Object.entries(forecast?.feature_importance || {}).map(([name, val]) => ({
    feature: name,
    importance: Number((val * 100).toFixed(1)),
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-[#172B43]">Solar Power Forecasting Center (8 × 15-Min)</h1>
          <p className="text-xs text-[#536579]">
            {forecast?.model_name || "XGBoost + Physics-Guided Irradiance Ensemble"} · Distinguishes Power (MW) from Energy (MWh)
          </p>
        </div>
        <div className="flex items-center gap-2">
          {forecast && <ProvenanceBadge status={forecast.weather_source_status} label="Weather" />}
          {forecast && <ProvenanceBadge status={forecast.data_status} label="Forecast" />}
        </div>
      </div>

      {loading && <div className="glass-panel rounded-xl p-6 text-xs font-mono text-[#20A69A]">Training chronological XGBoost &amp; Random Forest models...</div>}

      {forecast && (
        <>
          <div className="glass-panel-gold rounded-xl p-4 text-xs text-[#172B43]">
            <strong className="text-[#E5AD43]">AI Explanation:</strong> {forecast.explanation_text}
          </div>

          <div className="grid lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 glass-panel rounded-2xl p-5">
              <h2 className="font-display font-semibold text-base mb-4 text-[#172B43]">
                2-Hour Power Forecast with P10–P90 Uncertainty Bounds (MW)
              </h2>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#D8E1EB" />
                    <XAxis dataKey="block" stroke="#536579" fontSize={11} />
                    <YAxis stroke="#536579" fontSize={11} />
                    <Tooltip contentStyle={{ backgroundColor: "#FFFFFF", color: "#172B43", borderColor: "#D8E1EB", borderRadius: 10, fontSize: 12 }} />
                    <Area type="monotone" dataKey="upperMw" stroke="none" fill="#2878C7" fillOpacity={0.16} name="P90 Upper (MW)" />
                    <Area type="monotone" dataKey="lowerMw" stroke="none" fill="#FFFFFF" fillOpacity={0.9} name="P10 Lower (MW)" />
                    <Line type="monotone" dataKey="powerMw" stroke="#2878C7" strokeWidth={3} dot={{ r: 4 }} name="Predicted Power (MW)" />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-5 space-y-4">
              <h2 className="font-display font-semibold text-base text-[#172B43]">Chronological Model Benchmarks</h2>
              <div className="text-[11px] font-mono text-[#536579]">{forecast.evaluation_metrics.split}</div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
                  <div className="text-[#20A69A] font-semibold mb-1">XGBoost</div>
                  <div className="text-[#536579]">MAE: <span className="text-[#172B43]">{forecast.evaluation_metrics.xgboost.mae_mw} MW</span></div>
                  <div className="text-[#536579]">RMSE: <span className="text-[#172B43]">{forecast.evaluation_metrics.xgboost.rmse_mw} MW</span></div>
                  <div className="text-[#536579]">R²: <span className="text-[#172B43]">{forecast.evaluation_metrics.xgboost.r2}</span></div>
                </div>
                <div className="p-3 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB]">
                  <div className="text-[#2878C7] font-semibold mb-1">Random Forest</div>
                  <div className="text-[#536579]">MAE: <span className="text-[#172B43]">{forecast.evaluation_metrics.random_forest.mae_mw} MW</span></div>
                  <div className="text-[#536579]">RMSE: <span className="text-[#172B43]">{forecast.evaluation_metrics.random_forest.rmse_mw} MW</span></div>
                  <div className="text-[#536579]">R²: <span className="text-[#172B43]">{forecast.evaluation_metrics.random_forest.r2}</span></div>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-[#536579] mb-2">Feature Importance (%)</h3>
                <div className="h-40">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={featData.slice(0, 5)} layout="vertical">
                      <XAxis type="number" hide />
                      <YAxis type="category" dataKey="feature" width={95} stroke="#536579" fontSize={10} />
                      <Tooltip contentStyle={{ backgroundColor: "#FFFFFF", color: "#172B43", borderColor: "#D8E1EB", fontSize: 11 }} />
                      <Bar dataKey="importance" fill="#2878C7" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-5 overflow-x-auto">
            <h2 className="font-display font-semibold text-base mb-3 text-[#172B43]">Eight 15-Minute Forecast Intervals</h2>
            <table className="w-full min-w-[640px] text-xs text-left">
              <thead className="text-[#536579] border-b border-[#D8E1EB]">
                <tr>
                  <th className="py-2 pr-4">Block</th>
                  <th className="py-2 pr-4">Predicted Power (MW)</th>
                  <th className="py-2 pr-4">Predicted Energy (MWh)</th>
                  <th className="py-2 pr-4">P10 – P90 (MW)</th>
                  <th className="py-2 pr-4">GHI (W/m²)</th>
                  <th className="py-2 pr-4">Cloud (%)</th>
                  <th className="py-2">Confidence</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D8E1EB] font-mono">
                {forecast.intervals.map((iv) => (
                  <tr key={iv.interval_index}>
                    <td className="py-2.5 pr-4 text-[#20A69A]">Block {iv.interval_index}</td>
                    <td className="py-2.5 pr-4 text-[#E5AD43] font-semibold">{iv.predicted_power_mw.toFixed(2)} MW</td>
                    <td className="py-2.5 pr-4">{iv.predicted_energy_mwh.toFixed(3)} MWh</td>
                    <td className="py-2.5 pr-4 text-[#536579]">
                      {iv.lower_bound_mw.toFixed(2)} – {iv.upper_bound_mw.toFixed(2)}
                    </td>
                    <td className="py-2.5 pr-4">{iv.expected_ghi_wm2.toFixed(0)}</td>
                    <td className="py-2.5 pr-4">{iv.expected_cloud_cover_pct.toFixed(0)}%</td>
                    <td className="py-2.5 text-[#269B70]">{(iv.confidence * 100).toFixed(0)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};

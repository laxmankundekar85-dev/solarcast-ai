import React, { Suspense, lazy, useEffect, useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Cloud, Clock, ShieldCheck, Sun, Thermometer, Wind } from "lucide-react";
import { useMissionStore } from "../store/useMissionStore";
import { api } from "../services/api";
import { StatCard } from "../components/StatCard";
import { ProvenanceBadge } from "../components/ProvenanceBadge";
import { GenerationForecastResponse, OptimizationResponse } from "../types";

const EarthScene = lazy(() => import("../three/EarthScene").then((m) => ({ default: m.EarthScene })));
const SolarFarmTwin = lazy(() => import("../three/SolarFarmTwin").then((m) => ({ default: m.SolarFarmTwin })));

export const DashboardPage: React.FC = () => {
  const { plants, selectedPlantId, setSelectedPlantId, lowPerformanceMode } = useMissionStore();
  const selectedPlant = plants.find((p) => p.id === selectedPlantId) || plants[0] || null;

  const [forecast, setForecast] = useState<GenerationForecastResponse | null>(null);
  const [optimization, setOptimization] = useState<OptimizationResponse | null>(null);
  const [weather, setWeather] = useState<any>(null);
  const [sources, setSources] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedPlantId) return;
    let active = true;
    setLoading(true);
    setError(null);

    Promise.all([
      api.forecastGeneration(selectedPlantId, true),
      api.recommendCommitment({ plant_id: selectedPlantId, risk_preference: "BALANCED" }),
      api.getWeather(selectedPlantId),
      api.getDataSources(),
    ])
      .then(([fc, opt, w, ds]) => {
        if (!active) return;
        setForecast(fc);
        setOptimization(opt);
        setWeather(w);
        setSources(ds.sources || []);
      })
      .catch((e) => {
        if (active) setError(e.message || "Failed to load mission telemetry");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedPlantId]);

  const currentCloud = weather?.current?.cloud_cover_pct ?? forecast?.intervals[0]?.expected_cloud_cover_pct ?? 20;
  const currentPower = forecast?.intervals[0]?.predicted_power_mw ?? 0;
  const currentGhi = weather?.current?.ghi_wm2 ?? forecast?.intervals[0]?.expected_ghi_wm2 ?? 0;

  const chartData = (forecast?.intervals || []).map((iv, idx) => ({
    block: `T+${(idx + 1) * 15}m`,
    predictedMw: iv.predicted_power_mw,
    upperMw: iv.upper_bound_mw,
    origMw: optimization?.intervals[idx]?.original_commitment_mw ?? iv.predicted_power_mw,
    recMw: optimization?.intervals[idx]?.recommended_commitment_mw ?? iv.predicted_power_mw,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-[#172B43]">
            {selectedPlant ? selectedPlant.name : "Mission Control"}
          </h1>
          <p className="text-xs text-[#536579]">
            {selectedPlant
              ? `${selectedPlant.region}, ${selectedPlant.state} · ${selectedPlant.latitude.toFixed(2)}°N, ${selectedPlant.longitude.toFixed(2)}°E · AvC ${selectedPlant.available_capacity_mw} MW`
              : "Loading plant metadata..."}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {forecast?.cloud_arrival_eta_minutes != null && (
            <div className="px-3 py-1.5 rounded-lg bg-[#F7F9FC] border border-[#E5AD43]/40 text-xs font-mono text-[#E5AD43] flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              Cloud Arrival ETA: ~{forecast.cloud_arrival_eta_minutes} min (±10m)
            </div>
          )}
          {selectedPlant && <ProvenanceBadge status={selectedPlant.data_status} label="Plant" />}
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/40 text-xs text-rose-200">{error}</div>
      )}

      {/* Top KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          title="Next-Block Forecast"
          value={loading ? "..." : `${currentPower.toFixed(2)} MW`}
          subtitle={`Energy: ${(currentPower * 0.25).toFixed(2)} MWh · Conf ${((forecast?.overall_confidence || 0) * 100).toFixed(0)}%`}
          accent="blue"
          icon={<Sun className="w-5 h-5" />}
          status={forecast?.data_status || "FORECAST"}
        />
        <StatCard
          title="Solar Irradiance (GHI)"
          value={loading ? "..." : `${currentGhi.toFixed(0)} W/m²`}
          subtitle={`Temp ${weather?.current?.temperature_c?.toFixed(1) ?? "--"}°C · Wind ${weather?.current?.wind_speed_mps ?? "--"} m/s`}
          accent="cyan"
          icon={<Thermometer className="w-5 h-5" />}
          status={weather?.status || "LIVE"}
        />
        <StatCard
          title="Cloud Coverage"
          value={loading ? "..." : `${currentCloud.toFixed(0)}%`}
          subtitle={forecast?.explanation_text?.slice(0, 48) || "Optical flow tracking active"}
          accent="teal"
          icon={<Cloud className="w-5 h-5" />}
          status="SIMULATED"
        />
        <StatCard
          title="Expected Savings (2h)"
          value={loading ? "..." : `₹${(optimization?.expected_savings_inr ?? 0).toLocaleString("en-IN")}`}
          subtitle={`Orig ₹${(optimization?.original_total_penalty_inr ?? 0).toFixed(0)} → Opt ₹${(optimization?.optimized_total_penalty_inr ?? 0).toFixed(0)}`}
          accent="emerald"
          icon={<ShieldCheck className="w-5 h-5" />}
          status={optimization?.data_status || "ESTIMATED"}
        />
      </div>

      {/* 3D Earth + 3D Solar Farm Digital Twin */}
      <div className="grid lg:grid-cols-2 gap-5">
        <Suspense fallback={<div className="h-[380px] glass-panel rounded-2xl" />}>
          <EarthScene
            plants={plants}
            selectedPlant={selectedPlant}
            focusMode="plant"
            lowPerformance={lowPerformanceMode}
            onSelectPlant={setSelectedPlantId}
            className="h-[380px] w-full"
          />
        </Suspense>

        <Suspense fallback={<div className="h-[380px] glass-panel rounded-2xl" />}>
          <SolarFarmTwin
            plantName={selectedPlant?.name || "Solar Farm"}
            capacityMw={selectedPlant?.available_capacity_mw || 50}
            cloudCoverPct={currentCloud}
            predictedPowerMw={currentPower}
            lowPerformance={lowPerformanceMode}
          />
        </Suspense>
      </div>

      {/* 8-Interval Generation & Commitment Chart */}
      <div className="grid lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display font-semibold text-base text-[#172B43]">
                8-Interval Power Forecast vs. Smart Commitment (MW)
              </h2>
              <p className="text-xs text-[#536579]">{forecast?.explanation_text}</p>
            </div>
            <ProvenanceBadge status="FORECAST" />
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#D8E1EB" />
                <XAxis dataKey="block" stroke="#536579" fontSize={11} />
                <YAxis stroke="#536579" fontSize={11} />
                <Tooltip
                  contentStyle={{ backgroundColor: "#FFFFFF", color: "#172B43", borderColor: "#D8E1EB", borderRadius: 10, fontSize: 12 }}
                />
                <Area type="monotone" dataKey="upperMw" stroke="none" fill="#2878C7" fillOpacity={0.14} name="P90 Upper (MW)" />
                <Area type="monotone" dataKey="predictedMw" stroke="#2878C7" strokeWidth={2.5} fill="#2878C7" fillOpacity={0.15} name="Predicted Generation (MW)" />
                <Area type="monotone" dataKey="origMw" stroke="#D95C63" strokeDasharray="4 4" fill="none" name="Original Sched (MW)" />
                <Area type="monotone" dataKey="recMw" stroke="#269B70" strokeWidth={2.5} fill="none" name="Recommended (MW)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5 space-y-3">
          <h2 className="font-display font-semibold text-base flex items-center gap-2 text-[#172B43]">
            <Wind className="w-4 h-4 text-[#20A69A]" /> Data Source Health
          </h2>
          <div className="space-y-2.5">
            {sources.map((s) => (
              <div key={s.id} className="p-3 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB] space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#172B43]">{s.name}</span>
                  <ProvenanceBadge status={s.status} />
                </div>
                <p className="text-[11px] text-[#536579]">{s.notes}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

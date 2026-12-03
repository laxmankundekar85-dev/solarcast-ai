import React, { useEffect, useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Cloud, Navigation } from "lucide-react";
import { useMissionStore } from "../store/useMissionStore";
import { api } from "../services/api";
import { ProvenanceBadge } from "../components/ProvenanceBadge";

export const CloudIntelligencePage: React.FC = () => {
  const { selectedPlantId } = useMissionStore();
  const [shiftX, setShiftX] = useState(10);
  const [shiftY, setShiftY] = useState(4);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const runCloudForecast = async () => {
    setLoading(true);
    try {
      const res = await api.forecastClouds(selectedPlantId, shiftX, shiftY);
      setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedPlantId) runCloudForecast();
  }, [selectedPlantId]);

  const horizons = data?.motion?.horizons || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-[#172B43]">AI Cloud Movement &amp; Optical Flow</h1>
          <p className="text-xs text-[#536579]">
            OpenCV Farneback dense optical flow velocity estimation &amp; 15–120 min cloud advection.
          </p>
        </div>
        <ProvenanceBadge status={data?.detection?.data_status || "SIMULATED"} label="Imagery" />
      </div>

      <div className="glass-panel rounded-2xl p-4 flex flex-wrap items-center gap-6">
        <div className="flex items-center gap-3 text-xs">
          <span className="text-[#536579]">Cloud Drift X (px/frame):</span>
          <input type="range" min={-18} max={18} value={shiftX} onChange={(e) => setShiftX(Number(e.target.value))} className="accent-[#2878C7]" />
          <span className="font-mono text-[#20A69A] w-6">{shiftX}</span>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <span className="text-[#536579]">Cloud Drift Y (px/frame):</span>
          <input type="range" min={-18} max={18} value={shiftY} onChange={(e) => setShiftY(Number(e.target.value))} className="accent-[#2878C7]" />
          <span className="font-mono text-[#20A69A] w-6">{shiftY}</span>
        </div>
        <button
          onClick={runCloudForecast}
          disabled={loading}
          className="px-4 py-2 rounded-lg bg-[#2878C7] text-white font-semibold text-xs hover:bg-[#2878C7]/90 transition"
        >
          {loading ? "Computing Flow..." : "Re-run Optical Flow"}
        </button>
      </div>

      {data && (
        <>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="glass-panel rounded-xl p-4">
              <div className="text-xs text-[#536579]">Cloud Coverage</div>
              <div className="text-2xl font-display font-bold text-[#20A69A] mt-1">
                {data.detection.cloud_cover_pct}%
              </div>
              <div className="text-xs font-mono text-[#536579] mt-1">
                Class: {data.detection.cloud_density_class} · τ ≈ {data.detection.optical_depth_est}
              </div>
            </div>
            <div className="glass-panel rounded-xl p-4">
              <div className="text-xs text-[#536579]">Estimated Cloud Speed</div>
              <div className="text-2xl font-display font-bold text-[#2878C7] mt-1">
                {data.motion.speed_mps} m/s
              </div>
              <div className="text-xs font-mono text-[#536579] mt-1 flex items-center gap-1">
                <Navigation className="w-3 h-3" /> Bearing: {data.motion.direction_deg}°
              </div>
            </div>
            <div className="glass-panel rounded-xl p-4">
              <div className="text-xs text-[#536579]">Arrival Countdown</div>
              <div className="text-2xl font-display font-bold text-[#E5AD43] mt-1">
                {data.motion.arrival_eta_minutes != null ? `${data.motion.arrival_eta_minutes} min` : "Clear ROI"}
              </div>
              <div className="text-xs font-mono text-[#536579] mt-1">
                {data.motion.arrival_uncertainty_minutes ? `±${data.motion.arrival_uncertainty_minutes} min` : "No arrival"}
              </div>
            </div>
            <div className="glass-panel rounded-xl p-4">
              <div className="text-xs text-[#536579]">Motion Vectors Tracked</div>
              <div className="text-2xl font-display font-bold text-[#269B70] mt-1">
                {data.motion.vectors?.length || 0}
              </div>
              <div className="text-xs font-mono text-[#536579] mt-1">{data.motion.method}</div>
            </div>
          </div>

          <div className="grid lg:grid-cols-2 gap-5">
            <div className="glass-panel rounded-2xl p-5 space-y-3">
              <h2 className="font-display font-semibold text-base flex items-center gap-2 text-[#172B43]">
                <Cloud className="w-4 h-4 text-[#20A69A]" /> Satellite Cloud Mask &amp; Plant Target
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="text-[11px] text-[#536579] mb-1">Simulated INSAT Channel</div>
                  <img src={data.detection.raw_image_b64} alt="Raw channel" className="w-full rounded-lg border border-[#D8E1EB]" />
                </div>
                <div>
                  <div className="text-[11px] text-[#20A69A] mb-1">Segmented Cloud Mask</div>
                  <img src={data.detection.mask_overlay_b64} alt="Cloud mask" className="w-full rounded-lg border border-[#20A69A]/40" />
                </div>
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-5">
              <h2 className="font-display font-semibold text-base mb-4 text-[#172B43]">
                Predicted Cloud Coverage Over Plant (15–120 Min)
              </h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={horizons}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#D8E1EB" />
                    <XAxis dataKey="horizon_minutes" tickFormatter={(v) => `${v}m`} stroke="#536579" fontSize={11} />
                    <YAxis domain={[0, 100]} stroke="#536579" fontSize={11} />
                    <Tooltip
                      contentStyle={{ backgroundColor: "#FFFFFF", color: "#172B43", borderColor: "#D8E1EB", borderRadius: 10, fontSize: 12 }}
                    />
                    <Area
                      type="monotone"
                      dataKey="predicted_cloud_cover_pct"
                      stroke="#20A69A"
                      fill="#20A69A"
                      fillOpacity={0.2}
                      name="Predicted Cloud Cover (%)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

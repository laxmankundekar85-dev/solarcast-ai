import React, { Suspense, lazy, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, Cloud, Globe2, MapPin, Satellite, ShieldCheck, Sun, Zap } from "lucide-react";
import { useMissionStore } from "../store/useMissionStore";
import { CameraFocusMode } from "../three/EarthScene";
import { ProvenanceBadge } from "../components/ProvenanceBadge";

const EarthScene = lazy(() => import("../three/EarthScene").then((m) => ({ default: m.EarthScene })));
const SolarFarmTwin = lazy(() => import("../three/SolarFarmTwin").then((m) => ({ default: m.SolarFarmTwin })));

export const LandingPage: React.FC = () => {
  const navigate = useNavigate();
  const { plants, selectedPlantId, setSelectedPlantId, fetchPlants, lowPerformanceMode } = useMissionStore();
  const [heroFocus, setHeroFocus] = useState<CameraFocusMode>("space");
  const [demoCloudPct, setDemoCloudPct] = useState(28);

  useEffect(() => {
    fetchPlants();
  }, [fetchPlants]);

  const featuredPlant = plants.find((p) => p.id === selectedPlantId) || plants[0] || null;
  const capacityMw = featuredPlant?.available_capacity_mw ?? 48.5;
  const demoOutputMw = Math.max(0, capacityMw * 0.84 * (1 - (demoCloudPct / 100) * 0.68));

  return (
    <div className="min-h-screen bg-[#F3F6FA] text-[#172B43] overflow-x-hidden">
      {/* Top Navigation */}
      <nav className="sticky top-0 inset-x-0 z-40 px-6 py-3.5 flex items-center justify-between bg-white/90 backdrop-blur-md border-b border-[#D8E1EB]">
        <div className="flex items-center gap-2.5 font-display font-bold text-xl text-[#172B43]">
          <div className="w-8 h-8 rounded-lg bg-[#F3F6FA] border border-[#D8E1EB] flex items-center justify-center">
            <Zap className="w-4 h-4 text-[#E5AD43]" />
          </div>
          <span>
            SolarCast <span className="text-[#2878C7]">AI</span>
          </span>
        </div>

        <div className="hidden md:flex items-center gap-6 text-xs font-semibold text-[#536579]">
          <button onClick={() => navigate("/dashboard")} className="hover:text-[#2878C7] transition">
            Mission Control
          </button>
          <button onClick={() => navigate("/earth-explorer")} className="hover:text-[#2878C7] transition">
            3D Earth
          </button>
          <button onClick={() => navigate("/optimizer")} className="hover:text-[#2878C7] transition">
            Penalty Optimizer
          </button>
          <button onClick={() => navigate("/backtesting")} className="hover:text-[#2878C7] transition">
            Backtesting Lab
          </button>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => navigate("/earth-explorer")}
            className="px-3.5 py-2 rounded-lg text-xs font-semibold border border-[#2878C7]/30 bg-[#FFFFFF] text-[#2878C7] hover:bg-[#F3F6FA] transition"
          >
            Explore Earth
          </button>
          <button
            onClick={() => navigate("/dashboard")}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#2878C7] text-white hover:bg-[#0868C5] transition shadow-xs"
          >
            Launch Mission
          </button>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="py-10 lg:py-14 px-6 max-w-7xl mx-auto grid lg:grid-cols-12 gap-8 items-center">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="lg:col-span-5 space-y-5"
        >
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/90 backdrop-blur-md border border-[#D8E1EB] text-[11px] font-mono text-[#2878C7] font-semibold shadow-2xs">
            <Satellite className="w-3.5 h-3.5 text-[#20A69A]" />
            SPACE TECHNOLOGY × SOLAR AI
          </div>

          <h1 className="text-4xl sm:text-5xl font-display font-bold tracking-tight leading-[1.08] text-[#172B43]">
            See the Clouds Coming. Predict the Power.{" "}
            <span className="text-[#2878C7]">Avoid the Penalty.</span>
          </h1>

          <p className="text-sm sm:text-base text-[#536579] leading-relaxed">
            Unexpected cloud movement causes solar generation to fall below 15-minute grid commitments,
            triggering financial penalties. SolarCast AI tracks orbital cloud motion, forecasts 2-hour
            generation, and recommends financially safer schedules.
          </p>

          <div className="flex flex-wrap gap-3 pt-1">
            <button
              onClick={() => navigate("/dashboard")}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl font-semibold text-sm bg-[#2878C7] text-white hover:bg-[#0868C5] transition shadow-sm"
            >
              Launch Mission Control <ArrowRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => navigate("/earth-explorer")}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl font-semibold text-sm bg-[#FFFFFF] border border-[#2878C7]/35 text-[#2878C7] hover:bg-[#F3F6FA] transition shadow-2xs"
            >
              <Globe2 className="w-4 h-4 text-[#20A69A]" /> Explore 3D Earth
            </button>
          </div>

          {/* Three Compact Feature Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
            <div className="glass-panel p-3.5">
              <div className="text-sm font-display font-bold text-[#2878C7]">2-Hour Solar Forecast</div>
              <div className="text-[11px] text-[#536579] mt-0.5">8 × 15-min intervals (MW &amp; MWh)</div>
            </div>
            <div className="glass-panel p-3.5">
              <div className="text-sm font-display font-bold text-[#20A69A]">CVaR-95 Risk Optimizer</div>
              <div className="text-[11px] text-[#536579] mt-0.5">Monte Carlo penalty minimization</div>
            </div>
            <div className="glass-panel p-3.5">
              <div className="text-sm font-display font-bold text-[#269B70]">Zero-Leakage Backtesting</div>
              <div className="text-[11px] text-[#536579] mt-0.5">Strict causal historical replay</div>
            </div>
          </div>
        </motion.div>

        {/* Right: Large Interactive 3D Earth + Non-Overlapping Floating Plant Panel */}
        <div className="lg:col-span-7 relative">
          <div className="glass-panel p-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs">
              <span className="font-mono text-[11px] text-[#172B43] font-semibold flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#269B70] animate-pulse" />
                INTERACTIVE 3D EARTH &amp; INSAT ORBITS
              </span>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setHeroFocus("space")}
                  className={`px-2.5 py-1 rounded-md text-[10px] font-mono transition ${
                    heroFocus === "space" ? "bg-[#2878C7] text-white font-semibold" : "bg-[#F3F6FA] text-[#536579] hover:text-[#172B43]"
                  }`}
                >
                  Space View
                </button>
                <button
                  onClick={() => setHeroFocus("india")}
                  className={`px-2.5 py-1 rounded-md text-[10px] font-mono transition ${
                    heroFocus === "india" ? "bg-[#2878C7] text-white font-semibold" : "bg-[#F3F6FA] text-[#536579] hover:text-[#172B43]"
                  }`}
                >
                  India View
                </button>
              </div>
            </div>

            <div className="relative">
              <Suspense
                fallback={
                  <div className="h-[340px] sm:h-[440px] lg:h-[520px] rounded-2xl bg-[#061321] flex items-center justify-center text-xs font-mono text-[#20A69A]">
                    Loading NASA Blue Marble 3D Sphere...
                  </div>
                }
              >
                <EarthScene
                  plants={plants}
                  selectedPlant={featuredPlant}
                  focusMode={heroFocus}
                  onFocusModeChange={setHeroFocus}
                  lowPerformance={lowPerformanceMode}
                  showControlsOverlay={true}
                  onSelectPlant={(id) => {
                    setSelectedPlantId(id);
                    setHeroFocus("plant");
                  }}
                  className="h-[340px] sm:h-[440px] lg:h-[520px] w-full"
                />
              </Suspense>

              {/* Small Floating Glass Panel at Bottom-Right (does not cover the globe) */}
              {featuredPlant && (
                <div className="hidden sm:block absolute bottom-3 right-3 w-64 px-3.5 py-2.5 rounded-xl bg-white/88 backdrop-blur-md border border-[#D8E1EB] shadow-lg z-10">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono font-semibold text-[#2878C7] flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-[#E5AD43]" /> SELECTED PLANT
                    </span>
                    <ProvenanceBadge status={featuredPlant.data_status} />
                  </div>
                  <div className="mt-1 text-xs font-display font-bold text-[#172B43] truncate">
                    {featuredPlant.name}
                  </div>
                  <div className="mt-0.5 text-[11px] font-mono text-[#536579] flex justify-between">
                    <span>{featuredPlant.state}</span>
                    <span className="text-[#269B70] font-semibold">{featuredPlant.installed_capacity_mw} MW</span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Satellite-to-Panel Pipeline */}
      <section className="py-12 px-6 max-w-7xl mx-auto">
        <div className="mb-7">
          <h2 className="text-2xl sm:text-3xl font-display font-bold text-[#172B43]">
            Satellite-to-Panel Intelligence Workflow
          </h2>
          <p className="text-sm text-[#536579] mt-1">
            Connecting orbital cloud tracking to 15-minute solar power forecasting and financial optimization.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              step: "01",
              title: "Satellite & Weather Ingestion",
              desc: "Live Open-Meteo 15-min irradiance & NASA GIBS tiles, plus MOSDAC INSAT-3D/3DR/3DS HDF5 connector.",
              icon: Satellite,
              color: "text-[#20A69A]",
            },
            {
              step: "02",
              title: "AI Cloud Motion Nowcasting",
              desc: "OpenCV cloud segmentation & Farneback optical flow predict cloud arrival countdown over the plant.",
              icon: Cloud,
              color: "text-[#2878C7]",
            },
            {
              step: "03",
              title: "Solar Power Forecasting",
              desc: "XGBoost + Random Forest + solar geometry predict 8 intervals (MW & MWh) with P10/P90 uncertainty.",
              icon: Sun,
              color: "text-[#E5AD43]",
            },
            {
              step: "04",
              title: "Penalty & CVaR Optimizer",
              desc: "Configurable CERC/SERC DSM rules & gate-closure constraints minimize expected financial loss.",
              icon: ShieldCheck,
              color: "text-[#269B70]",
            },
          ].map((item) => (
            <div key={item.step} className="glass-panel p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs text-[#536579] font-semibold">STAGE {item.step}</span>
                <item.icon className={`w-5 h-5 ${item.color}`} />
              </div>
              <h3 className="font-display font-semibold text-base text-[#172B43]">{item.title}</h3>
              <p className="text-xs text-[#536579] leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Interactive 3D Solar Farm Digital Twin Preview */}
      <section className="pb-16 px-6 max-w-7xl mx-auto">
        <div className="glass-panel p-6 grid lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-4 space-y-4">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#F3F6FA] border border-[#D8E1EB] text-[10px] font-mono text-[#2878C7] font-semibold">
              3D DIGITAL TWIN
            </div>
            <h2 className="text-2xl font-display font-bold text-[#172B43]">
              Cloud Shading &amp; Solar Output Simulation
            </h2>
            <p className="text-xs text-[#536579] leading-relaxed">
              Adjust simulated cloud cover to observe moving cloud shadows across the solar arrays and the
              corresponding drop in estimated plant generation.
            </p>
            <div className="p-4 rounded-xl bg-[#F3F6FA] border border-[#D8E1EB] space-y-2">
              <div className="flex justify-between text-xs font-medium">
                <span className="text-[#536579]">Simulated Cloud Cover</span>
                <span className="font-mono text-[#2878C7] font-semibold">{demoCloudPct}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={95}
                value={demoCloudPct}
                onChange={(e) => setDemoCloudPct(Number(e.target.value))}
                className="w-full accent-[#2878C7]"
              />
              <div className="flex justify-between text-xs pt-1 border-t border-[#D8E1EB]">
                <span className="text-[#536579]">Estimated Output</span>
                <span className="font-mono font-bold text-[#269B70]">
                  {demoOutputMw.toFixed(2)} MW / {capacityMw} MW
                </span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-8">
            <Suspense fallback={<div className="h-[380px] rounded-2xl bg-[#F3F6FA]" />}>
              <SolarFarmTwin
                plantName={featuredPlant?.name || "Bhadla Solar Park — Block A"}
                capacityMw={capacityMw}
                cloudCoverPct={demoCloudPct}
                predictedPowerMw={demoOutputMw}
                lowPerformance={lowPerformanceMode}
              />
            </Suspense>
          </div>
        </div>
      </section>

      <footer className="py-8 px-6 border-t border-[#D8E1EB] bg-[#FFFFFF] text-center text-xs text-[#536579]">
        SolarCast AI — Scientific &amp; Transparent Forecasting. Simulated demo data and educational orbital simulations are explicitly labelled; live Open-Meteo &amp; NASA GIBS feeds include retrieval timestamps.
      </footer>
    </div>
  );
};

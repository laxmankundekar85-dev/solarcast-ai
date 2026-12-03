import React, { Suspense, lazy, useEffect, useState } from "react";
import { Layers, MapPin, Radio, Satellite } from "lucide-react";
import { useMissionStore } from "../store/useMissionStore";
import { CameraFocusMode, EarthLayerState } from "../three/EarthScene";
import { ProvenanceBadge } from "../components/ProvenanceBadge";
import { api } from "../services/api";

const EarthScene = lazy(() => import("../three/EarthScene").then((m) => ({ default: m.EarthScene })));

export const EarthExplorerPage: React.FC = () => {
  const { plants, selectedPlantId, setSelectedPlantId, lowPerformanceMode } = useMissionStore();
  const selectedPlant = plants.find((p) => p.id === selectedPlantId) || plants[0] || null;

  const [focusMode, setFocusMode] = useState<CameraFocusMode>("space");
  const [coverage, setCoverage] = useState<any>(null);
  const [layers, setLayers] = useState<EarthLayerState>({
    clouds: true,
    atmosphere: true,
    nightLights: true,
    satellites: true,
    coverageCones: true,
    plants: true,
  });

  useEffect(() => {
    if (selectedPlantId) {
      api.getSatelliteCoverage(selectedPlantId).then(setCoverage).catch(() => {});
    }
  }, [selectedPlantId]);

  const toggleLayer = (k: keyof EarthLayerState) => setLayers((prev) => ({ ...prev, [k]: !prev[k] }));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-[#172B43]">3D Earth &amp; INSAT Orbital Explorer</h1>
          <p className="text-xs text-[#536579]">
            NASA Blue Marble surface, atmospheric scattering, cloud sphere, and geostationary INSAT-3D/3DR/3DS geometry.
          </p>
        </div>
        <div className="flex items-center gap-1.5 bg-[#F7F9FC] p-1 rounded-xl border border-[#D8E1EB]">
          {(["space", "india", "plant"] as CameraFocusMode[]).map((mode) => (
            <button
              key={mode}
              onClick={() => setFocusMode(mode)}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono uppercase transition ${
                focusMode === mode
                  ? "bg-[#2878C7] text-white font-semibold"
                  : "text-[#536579] hover:text-[#172B43]"
              }`}
            >
              {mode} View
            </button>
          ))}
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 xl:col-span-9">
          <Suspense
            fallback={
              <div className="h-[360px] sm:h-[460px] lg:h-[600px] glass-panel rounded-2xl flex items-center justify-center text-xs font-mono text-[#20A69A]">
                Loading High-Resolution Earth Textures...
              </div>
            }
          >
            <EarthScene
              plants={plants}
              selectedPlant={selectedPlant}
              focusMode={focusMode}
              onFocusModeChange={setFocusMode}
              layers={layers}
              lowPerformance={lowPerformanceMode}
              onSelectPlant={(id) => {
                setSelectedPlantId(id);
                setFocusMode("plant");
              }}
              className="h-[360px] sm:h-[460px] lg:h-[600px] w-full"
            />
          </Suspense>
        </div>

        {/* Structured Right Panel */}
        <div className="lg:col-span-4 xl:col-span-3 space-y-4">
          {/* Layer Controls */}
          <div className="glass-panel rounded-2xl p-4 space-y-3">
            <div className="flex items-center gap-2 font-display font-semibold text-sm text-[#20A69A]">
              <Layers className="w-4 h-4" /> Visual Layer Controls
            </div>
            {(
              [
                ["clouds", "Cloud Sphere Layer"],
                ["atmosphere", "Atmospheric Scattering"],
                ["nightLights", "Night-Side City Lights"],
                ["satellites", "INSAT GEO Satellites"],
                ["coverageCones", "Subtle Coverage Cones"],
                ["plants", "Solar Plant Beacons"],
              ] as [keyof EarthLayerState, string][]
            ).map(([key, label]) => (
              <label key={key} className="flex items-center justify-between text-xs text-[#172B43] cursor-pointer py-0.5">
                <span className="text-[#536579]">{label}</span>
                <input
                  type="checkbox"
                  checked={layers[key]}
                  onChange={() => toggleLayer(key)}
                  className="accent-[#2878C7]"
                />
              </label>
            ))}
          </div>

          {/* Selected Plant Inspector */}
          {selectedPlant && (
            <div className="glass-panel-gold rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-mono text-[#E5AD43] flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" /> SELECTED PLANT
                </span>
                <ProvenanceBadge status={selectedPlant.data_status} />
              </div>
              <h3 className="font-display font-semibold text-sm text-[#172B43]">{selectedPlant.name}</h3>
              <p className="text-xs text-[#536579]">
                {selectedPlant.region}, {selectedPlant.state}
              </p>
              <div className="text-xs font-mono space-y-1.5 pt-2 border-t border-[#D8E1EB] text-[#172B43]">
                <div className="flex justify-between">
                  <span className="text-[#536579]">Coordinates</span>
                  <span>{selectedPlant.latitude.toFixed(3)}°N, {selectedPlant.longitude.toFixed(3)}°E</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#536579]">Installed / AvC</span>
                  <span className="text-[#E5AD43]">{selectedPlant.installed_capacity_mw} / {selectedPlant.available_capacity_mw} MW</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#536579]">Technology</span>
                  <span>{selectedPlant.configuration.panel_technology}</span>
                </div>
              </div>
            </div>
          )}

          {/* Satellite Observation Info */}
          <div className="glass-panel rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-mono text-[#20A69A] flex items-center gap-1">
                <Satellite className="w-3.5 h-3.5" /> SATELLITE GEOMETRY
              </span>
              <ProvenanceBadge status="SIMULATED" />
            </div>
            <div className="space-y-1.5 text-xs">
              {(coverage?.satellites || []).map((sat: any) => (
                <div key={sat.mission} className="flex items-center justify-between p-2 rounded-lg bg-[#F7F9FC] border border-[#D8E1EB]">
                  <span className="font-mono text-[#20A69A]">{sat.mission}</span>
                  <span className="font-mono text-[11px] text-[#536579]">{sat.sub_satellite_lon}°E · El {sat.elevation_deg}°</span>
                </div>
              ))}
            </div>
            <div className="text-[11px] text-[#536579] flex items-center gap-1.5 pt-1">
              <Radio className="w-3.5 h-3.5 text-[#269B70]" /> Hover or click any plant beacon on the globe to inspect.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

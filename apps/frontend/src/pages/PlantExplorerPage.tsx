import React, { useState } from "react";
import { Plus, Trash2, Upload } from "lucide-react";
import { useMissionStore } from "../store/useMissionStore";
import { api } from "../services/api";
import { ProvenanceBadge } from "../components/ProvenanceBadge";

export const PlantExplorerPage: React.FC = () => {
  const { plants, selectedPlantId, setSelectedPlantId, fetchPlants } = useMissionStore();
  const [showAdd, setShowAdd] = useState(false);
  const [uploadMsg, setUploadMsg] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: "",
    region: "",
    state: "Rajasthan",
    latitude: 26.9,
    longitude: 70.9,
    installed_capacity_mw: 25,
    available_capacity_mw: 24.5,
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.createPlant(form);
    setShowAdd(false);
    setForm({ ...form, name: "", region: "" });
    fetchPlants();
  };

  const handleCsvUpload = async (plantId: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const res = await api.uploadPlantCsv(plantId, file);
    setUploadMsg(`Uploaded ${res.records_ingested} real intervals (status: ${res.data_status}).`);
    fetchPlants();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-[#172B43]">Solar Plant Explorer &amp; Portfolio</h1>
          <p className="text-xs text-[#536579]">
            Manage solar farms, inspect panel/inverter configurations, or upload real 15-minute SCADA CSV telemetry.
          </p>
        </div>
        <button
          onClick={() => setShowAdd(!showAdd)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2878C7] text-white text-xs font-semibold hover:bg-[#2878C7]/90 transition"
        >
          <Plus className="w-4 h-4" /> Add Solar Plant
        </button>
      </div>

      {uploadMsg && (
        <div className="p-3 rounded-xl bg-[#269B70]/15 border border-[#269B70]/40 text-xs text-[#269B70]">
          {uploadMsg}
        </div>
      )}

      {showAdd && (
        <form onSubmit={handleCreate} className="glass-panel rounded-2xl p-5 grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <input
            required
            placeholder="Plant Name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="rounded-lg bg-[#F7F9FC] border border-[#D8E1EB] px-3 py-2 text-[#172B43]"
          />
          <input
            required
            placeholder="Region"
            value={form.region}
            onChange={(e) => setForm({ ...form, region: e.target.value })}
            className="rounded-lg bg-[#F7F9FC] border border-[#D8E1EB] px-3 py-2 text-[#172B43]"
          />
          <input
            required
            placeholder="State"
            value={form.state}
            onChange={(e) => setForm({ ...form, state: e.target.value })}
            className="rounded-lg bg-[#F7F9FC] border border-[#D8E1EB] px-3 py-2 text-[#172B43]"
          />
          <input
            required
            type="number"
            step="0.01"
            placeholder="Capacity (MW)"
            value={form.installed_capacity_mw}
            onChange={(e) =>
              setForm({
                ...form,
                installed_capacity_mw: Number(e.target.value),
                available_capacity_mw: Number(e.target.value) * 0.97,
              })
            }
            className="rounded-lg bg-[#F7F9FC] border border-[#D8E1EB] px-3 py-2 text-[#172B43]"
          />
          <input
            required
            type="number"
            step="0.0001"
            placeholder="Latitude"
            value={form.latitude}
            onChange={(e) => setForm({ ...form, latitude: Number(e.target.value) })}
            className="rounded-lg bg-[#F7F9FC] border border-[#D8E1EB] px-3 py-2 text-[#172B43]"
          />
          <input
            required
            type="number"
            step="0.0001"
            placeholder="Longitude"
            value={form.longitude}
            onChange={(e) => setForm({ ...form, longitude: Number(e.target.value) })}
            className="rounded-lg bg-[#F7F9FC] border border-[#D8E1EB] px-3 py-2 text-[#172B43]"
          />
          <button type="submit" className="lg:col-span-2 rounded-lg bg-[#269B70] text-white font-semibold py-2">
            Save Plant
          </button>
        </form>
      )}

      <div className="grid md:grid-cols-2 gap-4">
        {plants.map((p) => (
          <div
            key={p.id}
            onClick={() => setSelectedPlantId(p.id)}
            className={`glass-panel rounded-2xl p-5 cursor-pointer transition border ${
              selectedPlantId === p.id ? "border-[#E5AD43] shadow-md" : "border-[#D8E1EB] hover:border-[#20A69A]/50"
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-display font-semibold text-base text-[#172B43]">{p.name}</h3>
                <p className="text-xs text-[#536579]">
                  {p.region}, {p.state} · {p.latitude.toFixed(3)}°N, {p.longitude.toFixed(3)}°E
                </p>
              </div>
              <ProvenanceBadge status={p.data_status} />
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2 text-xs font-mono">
              <div className="p-2.5 rounded-lg bg-[#F7F9FC] border border-[#D8E1EB]">
                <div className="text-[#536579] text-[10px]">Installed</div>
                <div className="text-[#E5AD43] font-bold">{p.installed_capacity_mw} MW</div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#F7F9FC] border border-[#D8E1EB]">
                <div className="text-[#536579] text-[10px]">AvC</div>
                <div className="text-[#20A69A] font-bold">{p.available_capacity_mw} MW</div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#F7F9FC] border border-[#D8E1EB]">
                <div className="text-[#536579] text-[10px]">Technology</div>
                <div className="truncate text-[#172B43]">{p.configuration.panel_technology}</div>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between gap-2" onClick={(e) => e.stopPropagation()}>
              <label className="inline-flex items-center gap-1.5 text-xs text-[#20A69A] hover:underline cursor-pointer">
                <Upload className="w-3.5 h-3.5" /> Upload Generation CSV
                <input type="file" accept=".csv" onChange={(e) => handleCsvUpload(p.id, e)} className="hidden" />
              </label>

              {plants.length > 1 && (
                <button
                  onClick={async () => {
                    await api.deletePlant(p.id);
                    fetchPlants();
                  }}
                  className="text-xs text-rose-400 hover:text-rose-300 inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Remove
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

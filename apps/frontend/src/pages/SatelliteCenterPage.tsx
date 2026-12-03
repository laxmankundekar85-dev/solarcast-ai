import React, { useEffect, useState } from "react";
import { Satellite, Upload } from "lucide-react";
import { api } from "../services/api";
import { ProvenanceBadge } from "../components/ProvenanceBadge";

export const SatelliteCenterPage: React.FC = () => {
  const [missions, setMissions] = useState<any[]>([]);
  const [mosdac, setMosdac] = useState<any>(null);
  const [gibs, setGibs] = useState<any>(null);
  const [uploadResult, setUploadResult] = useState<any>(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    api.getMissions().then((res) => {
      setMissions(res.missions || []);
      setMosdac(res.mosdac_connection);
    });
    api.getSatelliteObservations().then((res) => setGibs(res.nasa_gibs));
  }, []);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const res = await api.uploadSatelliteImage(file);
      setUploadResult(res);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-[#172B43]">Satellite Intelligence Center</h1>
          <p className="text-xs text-[#536579]">
            ISRO INSAT-3D/3DR/3DS mission status, live NASA GIBS MODIS/Himawari imagery, and custom frame cloud segmentation.
          </p>
        </div>
        {mosdac && <ProvenanceBadge status={mosdac.status} label="MOSDAC" />}
      </div>

      {mosdac && !mosdac.configured && (
        <div className="p-4 rounded-xl bg-[#F7F9FC] border border-[#E5AD43]/40 text-xs text-[#172B43]">
          <strong className="text-[#E5AD43]">ISRO MOSDAC Status:</strong> {mosdac.message}
        </div>
      )}

      <div className="grid md:grid-cols-3 gap-4">
        {missions.map((m) => (
          <div key={m.id} className="glass-panel rounded-xl p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-display font-bold text-[#20A69A] flex items-center gap-1.5">
                <Satellite className="w-4 h-4" /> {m.mission_code}
              </span>
              <ProvenanceBadge status={m.access_status} />
            </div>
            <div className="text-xs text-[#172B43] font-medium">{m.name}</div>
            <div className="text-[11px] font-mono text-[#536579]">
              {m.orbit_type} · {m.sub_satellite_lon}°E · {m.temporal_resolution_min} min / {m.spatial_resolution_km} km
            </div>
            <p className="text-[11px] text-[#536579]">{m.notes}</p>
          </div>
        ))}
      </div>

      {gibs && (
        <div className="glass-panel rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display font-semibold text-base text-[#172B43]">NASA GIBS Public Satellite Tiles (India Sector)</h2>
              <p className="text-xs text-[#536579]">Observation Date: {gibs.observation_date}</p>
            </div>
            <ProvenanceBadge status={gibs.status} label="NASA GIBS" />
          </div>
          <div className="grid md:grid-cols-2 gap-4">
            {(gibs.layers || []).map((layer: any) => (
              <div key={layer.key} className="p-3 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB] space-y-2">
                <div className="text-xs font-medium text-[#20A69A]">{layer.name}</div>
                <img
                  src={layer.sample_tile_url}
                  alt={layer.name}
                  className="w-full h-56 object-cover rounded-lg border border-[#D8E1EB]"
                />
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="glass-panel rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display font-semibold text-base text-[#172B43]">Upload Satellite Image for Cloud Segmentation</h2>
            <p className="text-xs text-[#536579]">Runs OpenCV adaptive thresholding &amp; optical depth estimation.</p>
          </div>
          <label className="cursor-pointer inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#2878C7] text-xs font-semibold text-[#172B43] hover:bg-[#2878C7]/90">
            <Upload className="w-4 h-4" /> {uploading ? "Processing..." : "Upload PNG/JPEG"}
            <input type="file" accept="image/*" onChange={handleUpload} className="hidden" />
          </label>
        </div>

        {uploadResult && (
          <div className="grid md:grid-cols-2 gap-4 pt-2">
            <div>
              <div className="text-xs text-[#536579] mb-1">Original Grayscale Channel</div>
              <img src={uploadResult.raw_image_b64} alt="Raw" className="w-full max-h-64 object-contain rounded-lg bg-[#F3F6FA] border border-[#D8E1EB]" />
            </div>
            <div>
              <div className="text-xs text-[#20A69A] mb-1">
                Cloud Mask Overlay ({uploadResult.cloud_cover_pct}% · {uploadResult.cloud_density_class})
              </div>
              <img src={uploadResult.mask_overlay_b64} alt="Mask" className="w-full max-h-64 object-contain rounded-lg bg-[#F3F6FA] border border-[#20A69A]/40" />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

import React, { useEffect, useState } from "react";
import { Download, FileSpreadsheet, FileText } from "lucide-react";
import { useMissionStore } from "../store/useMissionStore";
import { api } from "../services/api";
import { ProvenanceBadge } from "../components/ProvenanceBadge";

export const ReportsCenterPage: React.FC = () => {
  const { selectedPlantId } = useMissionStore();
  const [reports, setReports] = useState<any[]>([]);
  const [sources, setSources] = useState<any[]>([]);
  const [generating, setGenerating] = useState(false);

  const load = () => {
    api.getReports().then((r) => setReports(r.reports || []));
    api.getDataSources().then((s) => setSources(s.sources || []));
  };

  useEffect(() => {
    load();
  }, []);

  const handleGenerate = async (fmt: "pdf" | "csv") => {
    setGenerating(true);
    try {
      await api.generateReport(selectedPlantId, fmt, "BALANCED");
      load();
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-[#172B43]">Reports &amp; Data Provenance Center</h1>
          <p className="text-xs text-[#536579]">
            Generate professional PDF &amp; CSV mission reports and inspect data source quality flags.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => handleGenerate("pdf")}
            disabled={generating}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#E5AD43] text-[#172B43] text-xs font-semibold hover:bg-[#E5AD43]/90 transition"
          >
            <FileText className="w-4 h-4" /> Generate PDF
          </button>
          <button
            onClick={() => handleGenerate("csv")}
            disabled={generating}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2878C7] text-white text-xs font-semibold hover:bg-[#2878C7]/90 transition"
          >
            <FileSpreadsheet className="w-4 h-4" /> Export CSV
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        <div className="glass-panel rounded-2xl p-5 space-y-3">
          <h2 className="font-display font-semibold text-base text-[#172B43]">Generated Reports</h2>
          {reports.length === 0 ? (
            <p className="text-xs text-[#536579]">No reports generated yet. Click Generate PDF or Export CSV above.</p>
          ) : (
            <div className="space-y-2">
              {reports.map((r) => (
                <div key={r.id} className="p-3 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB] flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-[#172B43]">{r.title}</div>
                    <div className="text-[11px] font-mono text-[#536579] mt-0.5">{r.created_at}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <ProvenanceBadge status={r.data_status} />
                    <a
                      href={r.download_url}
                      target="_blank"
                      rel="noreferrer"
                      className="p-2 rounded-lg bg-[#F7F9FC] border border-[#D8E1EB] text-[#20A69A] hover:border-[#20A69A]"
                    >
                      <Download className="w-4 h-4" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="glass-panel rounded-2xl p-5 space-y-3">
          <h2 className="font-display font-semibold text-base text-[#172B43]">Data Quality &amp; Source Registry</h2>
          <div className="space-y-2.5">
            {sources.map((s) => (
              <div key={s.id} className="p-3 rounded-xl bg-[#F7F9FC] border border-[#D8E1EB] space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#172B43]">{s.name}</span>
                  <ProvenanceBadge status={s.status} />
                </div>
                <div className="text-[11px] font-mono text-[#536579]">
                  Type: {s.source_type} · Quality Score: {(s.quality_score * 100).toFixed(0)}%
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

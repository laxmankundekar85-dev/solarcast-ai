import React from "react";
import { DataStatus } from "../types";

const STATUS_STYLES: Record<DataStatus, { bg: string; text: string; dot: string }> = {
  LIVE: { bg: "bg-[#269B70]/10 border-[#269B70]/35", text: "text-[#269B70]", dot: "bg-[#269B70] animate-pulse" },
  HISTORICAL: { bg: "bg-[#2878C7]/10 border-[#2878C7]/35", text: "text-[#0868C5]", dot: "bg-[#2878C7]" },
  SIMULATED: { bg: "bg-[#E5AD43]/15 border-[#E5AD43]/45", text: "text-[#9E6E12]", dot: "bg-[#E5AD43]" },
  ESTIMATED: { bg: "bg-[#20A69A]/12 border-[#20A69A]/35", text: "text-[#167A71]", dot: "bg-[#20A69A]" },
  FORECAST: { bg: "bg-[#2878C7]/10 border-[#2878C7]/35", text: "text-[#2878C7]", dot: "bg-[#2878C7] animate-pulse" },
  UNAVAILABLE: { bg: "bg-[#D95C63]/12 border-[#D95C63]/40", text: "text-[#D95C63]", dot: "bg-[#D95C63]" },
};

export const ProvenanceBadge: React.FC<{ status: DataStatus | string; label?: string }> = ({ status, label }) => {
  const s = STATUS_STYLES[status as DataStatus] || STATUS_STYLES.SIMULATED;
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-semibold border ${s.bg} ${s.text}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${s.dot}`} />
      {label ? `${label}: ${status}` : status}
    </span>
  );
};

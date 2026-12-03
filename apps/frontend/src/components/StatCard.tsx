import React from "react";
import { motion } from "framer-motion";
import { DataStatus } from "../types";
import { ProvenanceBadge } from "./ProvenanceBadge";

interface StatCardProps {
  title: string;
  value: string;
  subtitle?: string;
  accent?: "blue" | "cyan" | "gold" | "violet" | "emerald" | "teal";
  icon?: React.ReactNode;
  status?: DataStatus;
}

const ACCENT_ICON_BG = {
  blue: "bg-[#2878C7]/12 text-[#2878C7]",
  cyan: "bg-[#20A69A]/12 text-[#20A69A]",
  teal: "bg-[#20A69A]/12 text-[#20A69A]",
  gold: "bg-[#E5AD43]/16 text-[#B78118]",
  violet: "bg-[#2878C7]/12 text-[#0868C5]",
  emerald: "bg-[#269B70]/12 text-[#269B70]",
};

const ACCENT_VALUE = {
  blue: "text-[#0868C5]",
  cyan: "text-[#172B43]",
  teal: "text-[#172B43]",
  gold: "text-[#172B43]",
  violet: "text-[#172B43]",
  emerald: "text-[#269B70]",
};

export const StatCard: React.FC<StatCardProps> = ({
  title,
  value,
  subtitle,
  accent = "blue",
  icon,
  status,
}) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -2 }}
      transition={{ duration: 0.22 }}
      className="glass-panel p-4"
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] uppercase tracking-wider text-[#536579] font-semibold">{title}</span>
        {icon && <div className={`p-1.5 rounded-lg ${ACCENT_ICON_BG[accent]}`}>{icon}</div>}
      </div>
      <div className={`mt-2 text-2xl font-display font-bold tracking-tight ${ACCENT_VALUE[accent]}`}>
        {value}
      </div>
      <div className="mt-2.5 flex items-center justify-between gap-2 min-h-[20px]">
        {subtitle && <span className="text-xs text-[#536579] truncate">{subtitle}</span>}
        {status && <ProvenanceBadge status={status} />}
      </div>
    </motion.div>
  );
};

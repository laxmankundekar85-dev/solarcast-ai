import React, { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Activity,
  BarChart3,
  Bell,
  ChevronRight,
  Cloud,
  Compass,
  Cpu,
  FileText,
  Globe2,
  History,
  LayoutDashboard,
  Menu,
  Satellite,
  ShieldCheck,
  Sun,
  UserCircle2,
  X,
  Zap,
} from "lucide-react";
import { useMissionStore } from "../store/useMissionStore";
import { ProvenanceBadge } from "../components/ProvenanceBadge";
import { MissionCopilot } from "../components/MissionCopilot";

const NAV_GROUPS = [
  {
    group: "SPACE & WEATHER",
    items: [
      { to: "/dashboard", label: "Mission Control", desc: "Real-time plant telemetry, 2h forecast & financial risk", icon: LayoutDashboard },
      { to: "/earth-explorer", label: "3D Earth Explorer", desc: "Interactive NASA Blue Marble globe & INSAT GEO orbits", icon: Globe2 },
      { to: "/satellites", label: "Satellite Center", desc: "INSAT-3D/3DR/3DS status & NASA GIBS cloud imagery", icon: Satellite },
      { to: "/cloud-ai", label: "AI Cloud Motion", desc: "OpenCV Farneback optical flow & arrival countdown", icon: Cloud },
    ],
  },
  {
    group: "FORECAST & OPTIMIZATION",
    items: [
      { to: "/power-forecast", label: "Power Forecast", desc: "8 × 15-min MW/MWh prediction & uncertainty intervals", icon: Sun },
      { to: "/optimizer", label: "Penalty Optimizer", desc: "Monte Carlo + CVaR-95 commitment optimization", icon: ShieldCheck },
      { to: "/financial-impact", label: "Financial Impact", desc: "Penalty exposure comparison & savings analysis", icon: BarChart3 },
      { to: "/backtesting", label: "Backtesting Lab", desc: "Zero-leakage chronological historical replay", icon: History },
    ],
  },
  {
    group: "ASSETS & GOVERNANCE",
    items: [
      { to: "/plants", label: "Solar Plants", desc: "Manage solar farms & upload 15-min SCADA CSVs", icon: Compass },
      { to: "/reports", label: "Reports & Quality", desc: "PDF/CSV exports & data source provenance monitor", icon: FileText },
    ],
  },
];

const ALL_NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

export const MissionLayout: React.FC = () => {
  const {
    plants,
    selectedPlantId,
    setSelectedPlantId,
    fetchPlants,
    fetchAlerts,
    alerts,
    ackAlert,
    lowPerformanceMode,
    setLowPerformanceMode,
  } = useMissionStore();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    fetchPlants();
    fetchAlerts();
  }, [fetchPlants, fetchAlerts]);

  const unreadCount = alerts.filter((a) => !a.is_acknowledged).length;
  const activeRoute = ALL_NAV_ITEMS.find((n) => location.pathname.startsWith(n.to)) || ALL_NAV_ITEMS[0];

  return (
    <div className="min-h-screen bg-[#F3F6FA] text-[#172B43] flex flex-col lg:flex-row">
      {/* Mobile Header */}
      <div className="lg:hidden flex items-center justify-between px-4 py-3 border-b border-[#D8E1EB] bg-[#FFFFFF] sticky top-0 z-40">
        <button onClick={() => navigate("/")} className="flex items-center gap-2 font-display font-bold text-lg text-[#172B43]">
          <Zap className="w-5 h-5 text-[#E5AD43]" />
          <span>SolarCast <span className="text-[#2878C7]">AI</span></span>
        </button>
        <div className="flex items-center gap-2 relative">
          <button
            onClick={() => setAlertsOpen(!alertsOpen)}
            className="relative p-2 rounded-lg border border-[#D8E1EB] bg-[#F7F9FC] text-[#172B43]"
            aria-label="Mobile Mission Alerts"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#E5AD43] text-[#172B43] text-[10px] font-bold flex items-center justify-center">
                {unreadCount}
              </span>
            )}
          </button>
          <button onClick={() => setSidebarOpen(!sidebarOpen)} className="p-2 rounded-lg border border-[#D8E1EB] bg-[#F7F9FC] text-[#172B43]" aria-label="Toggle Navigation">
            {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>

          {alertsOpen && (
            <div className="absolute right-0 top-12 w-72 max-w-[calc(100vw-2rem)] glass-panel-elevated p-3 z-50 space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-[#172B43]">
                <span>Mission Risk Alerts</span>
                <button onClick={() => setAlertsOpen(false)} className="text-[#536579]">✕</button>
              </div>
              {alerts.length === 0 ? (
                <p className="text-xs text-[#8291A3]">No active alerts.</p>
              ) : (
                alerts.slice(0, 4).map((a) => (
                  <div key={a.id} className="p-2 rounded-lg bg-[#F7F9FC] border border-[#D8E1EB] text-xs space-y-1">
                    <div className="font-semibold text-[#9E6E12]">{a.title}</div>
                    <p className="text-[#536579] text-[11px]">{a.message}</p>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 bg-[#061321]/50 backdrop-blur-xs z-25 lg:hidden"
        />
      )}

      {/* Fixed Dark Navy Sidebar (#10243A) */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-30 h-screen w-64 pt-14 lg:pt-0 bg-[#10243A] text-white flex flex-col justify-between transition-transform duration-200 shadow-xl ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        }`}
      >
        <div className="p-4 overflow-y-auto">
          <button
            onClick={() => navigate("/")}
            className="hidden lg:flex items-center gap-2.5 px-2 py-2 mb-5 font-display font-bold text-lg tracking-tight w-full text-left"
          >
            <div className="w-9 h-9 rounded-xl bg-[#183350] border border-[#27496D] flex items-center justify-center">
              <Zap className="w-4 h-4 text-[#E5AD43]" />
            </div>
            <div>
              <div className="leading-none text-white">
                SolarCast <span className="text-[#2878C7]">AI</span>
              </div>
              <div className="text-[10px] font-mono text-[#AAB9CA] mt-0.5">WEATHER OPS CENTER</div>
            </div>
          </button>

          {/* Active Solar Plant Card */}
          <div className="mb-5 p-3 rounded-xl bg-[#17314D] border border-[#27496D]">
            <label className="block text-[10px] uppercase tracking-widest text-[#AAB9CA] mb-1.5 font-semibold">
              Active Solar Plant
            </label>
            <select
              value={selectedPlantId}
              onChange={(e) => setSelectedPlantId(Number(e.target.value))}
              className="w-full rounded-lg bg-[#10243A] border border-[#27496D] px-2.5 py-2 text-xs text-white font-medium focus:outline-none focus:border-[#2878C7]"
            >
              {plants.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name.split("—")[0].trim()} ({p.installed_capacity_mw} MW)
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-4">
            {NAV_GROUPS.map((grp) => (
              <div key={grp.group}>
                <div className="text-[10px] uppercase tracking-widest text-[#8291A3] px-2.5 mb-1.5 font-semibold">
                  {grp.group}
                </div>
                <nav className="space-y-1">
                  {grp.items.map(({ to, label, icon: Icon }) => (
                    <NavLink
                      key={to}
                      to={to}
                      onClick={() => setSidebarOpen(false)}
                      className={({ isActive }) =>
                        `flex items-center gap-3 px-3 py-2 rounded-xl text-[13px] transition-all border ${
                          isActive
                            ? "bg-[#2878C7] text-white border-[#2878C7] font-semibold shadow-sm"
                            : "border-transparent text-[#D6E0EB] hover:text-white hover:bg-[#183350]"
                        }`
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <Icon className={`w-4 h-4 shrink-0 ${isActive ? "text-white" : "text-[#8291A3]"}`} />
                          <span className="truncate">{label}</span>
                          {isActive && <span className="ml-auto w-1.5 h-4 rounded-full bg-[#20A69A]" />}
                        </>
                      )}
                    </NavLink>
                  ))}
                </nav>
              </div>
            ))}
          </div>
        </div>

        <div className="p-4 border-t border-[#1D3957] bg-[#0D1E31] space-y-3">
          <label className="flex items-center justify-between text-xs text-[#D6E0EB] cursor-pointer">
            <span className="flex items-center gap-1.5 font-medium">
              <Cpu className="w-3.5 h-3.5 text-[#E5AD43]" /> Low-Perf 3D Mode
            </span>
            <input
              type="checkbox"
              checked={lowPerformanceMode}
              onChange={(e) => setLowPerformanceMode(e.target.checked)}
              className="accent-[#20A69A]"
            />
          </label>
          <div className="flex items-center justify-between text-[11px] text-[#D6E0EB]">
            <span className="flex items-center gap-1.5 font-medium">
              <Activity className="w-3.5 h-3.5 text-[#20A69A]" /> Telemetry
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-[#183350] text-[#E5AD43] border border-[#E5AD43]/40">
              SIMULATED
            </span>
          </div>
          <div className="pt-2 border-t border-[#1D3957] flex items-center gap-2.5 text-xs">
            <UserCircle2 className="w-5 h-5 text-[#20A69A] shrink-0" />
            <div className="min-w-0">
              <div className="text-white font-semibold truncate">Mission Operator</div>
              <div className="text-[10px] font-mono text-[#8291A3] truncate">Grid Dispatch Analyst</div>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 bg-[#F3F6FA]">
        <header className="hidden lg:flex items-center justify-between px-6 py-3.5 border-b border-[#D8E1EB] bg-[#FFFFFF] sticky top-0 z-20">
          <div className="flex items-center gap-3.5">
            <span className="px-2.5 py-1 rounded-md bg-[#20A69A]/12 border border-[#20A69A]/30 text-[10px] font-mono text-[#20A69A] tracking-wider font-semibold">
              MISSION CONTROL
            </span>
            <div>
              <div className="flex items-center gap-1.5 text-[11px] text-[#536579]">
                <span>SolarCast AI</span>
                <ChevronRight className="w-3 h-3" />
                <span className="text-[#2878C7] font-semibold">{activeRoute.label}</span>
              </div>
              <div className="text-sm font-display font-bold text-[#172B43]">{activeRoute.desc}</div>
            </div>
          </div>

          <div className="flex items-center gap-3 relative">
            <div className="px-3 py-1 rounded-lg bg-[#F7F9FC] border border-[#D8E1EB] text-[11px] font-mono text-[#269B70] font-semibold flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[#269B70] animate-pulse" />
              Open-Meteo &amp; NASA GIBS Live
            </div>

            <button
              onClick={() => setAlertsOpen(!alertsOpen)}
              className="relative p-2 rounded-lg bg-[#F7F9FC] border border-[#D8E1EB] hover:border-[#2878C7] transition"
              aria-label="Mission Alerts"
            >
              <Bell className="w-4 h-4 text-[#172B43]" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#E5AD43] text-[#172B43] text-[10px] font-bold flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>

            <button
              onClick={() => navigate("/dashboard")}
              className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#2878C7] text-white hover:bg-[#0868C5] transition shadow-2xs"
            >
              Launch Mission
            </button>

            {alertsOpen && (
              <div className="absolute right-0 top-12 w-80 glass-panel-elevated p-3 z-50 space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-[#172B43]">
                  <span>Mission Risk Alerts</span>
                  <button onClick={() => setAlertsOpen(false)} className="text-[#536579] hover:text-[#172B43]">
                    ✕
                  </button>
                </div>
                {alerts.length === 0 ? (
                  <p className="text-xs text-[#8291A3]">No active alerts.</p>
                ) : (
                  alerts.slice(0, 5).map((a) => (
                    <div key={a.id} className="p-2.5 rounded-lg bg-[#F7F9FC] border border-[#D8E1EB] text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#9E6E12]">{a.title}</span>
                        <ProvenanceBadge status={a.data_status} />
                      </div>
                      <p className="text-[#536579] text-[11px]">{a.message}</p>
                      {!a.is_acknowledged && (
                        <button
                          onClick={() => ackAlert(a.id)}
                          className="text-[10px] text-[#2878C7] font-semibold hover:underline"
                        >
                          Acknowledge
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
          >
            <Outlet />
          </motion.div>
        </main>
        <MissionCopilot />
      </div>
    </div>
  );
};

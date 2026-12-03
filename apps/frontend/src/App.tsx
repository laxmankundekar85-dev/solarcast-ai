import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { MissionLayout } from "./layouts/MissionLayout";
import { LandingPage } from "./pages/LandingPage";
import { DashboardPage } from "./pages/DashboardPage";
import { EarthExplorerPage } from "./pages/EarthExplorerPage";
import { SatelliteCenterPage } from "./pages/SatelliteCenterPage";
import { CloudIntelligencePage } from "./pages/CloudIntelligencePage";
import { PowerForecastPage } from "./pages/PowerForecastPage";
import { OptimizerPage } from "./pages/OptimizerPage";
import { FinancialImpactPage } from "./pages/FinancialImpactPage";
import { BacktestingLabPage } from "./pages/BacktestingLabPage";
import { PlantExplorerPage } from "./pages/PlantExplorerPage";
import { ReportsCenterPage } from "./pages/ReportsCenterPage";

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route element={<MissionLayout />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/earth-explorer" element={<EarthExplorerPage />} />
          <Route path="/satellites" element={<SatelliteCenterPage />} />
          <Route path="/cloud-ai" element={<CloudIntelligencePage />} />
          <Route path="/power-forecast" element={<PowerForecastPage />} />
          <Route path="/optimizer" element={<OptimizerPage />} />
          <Route path="/financial-impact" element={<FinancialImpactPage />} />
          <Route path="/backtesting" element={<BacktestingLabPage />} />
          <Route path="/plants" element={<PlantExplorerPage />} />
          <Route path="/reports" element={<ReportsCenterPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;

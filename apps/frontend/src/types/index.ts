export type DataStatus = "LIVE" | "HISTORICAL" | "SIMULATED" | "ESTIMATED" | "FORECAST" | "UNAVAILABLE";

export interface PlantConfiguration {
  panel_technology: string;
  panel_tilt_deg: number;
  panel_azimuth_deg: number;
  panel_efficiency: number;
  inverter_capacity_mw: number;
  grid_substation: string;
}

export interface SolarPlant {
  id: number;
  name: string;
  region: string;
  state: string;
  country: string;
  latitude: number;
  longitude: number;
  installed_capacity_mw: number;
  available_capacity_mw: number;
  status: string;
  data_status: DataStatus;
  configuration: PlantConfiguration;
}

export interface ForecastInterval {
  interval_index: number;
  interval_start: string;
  interval_end: string;
  predicted_power_mw: number;
  predicted_energy_mwh: number;
  lower_bound_mw: number;
  upper_bound_mw: number;
  expected_ghi_wm2: number;
  expected_cloud_cover_pct: number;
  confidence: number;
}

export interface GenerationForecastResponse {
  forecast_id?: number;
  plant_id: number;
  plant_name: string;
  model_name: string;
  model_version: string;
  overall_confidence: number;
  explanation_text: string;
  feature_importance: Record<string, number>;
  evaluation_metrics: {
    xgboost: Record<string, number>;
    random_forest: Record<string, number>;
    split: string;
  };
  intervals: ForecastInterval[];
  weather_source_status: DataStatus;
  cloud_arrival_eta_minutes: number | null;
  data_status: DataStatus;
  issued_at: string;
}

export interface OptimizationInterval {
  interval_index: number;
  interval_start: string;
  interval_end: string;
  predicted_power_mw: number;
  original_commitment_mw: number;
  recommended_commitment_mw: number;
  expected_shortfall_mw: number;
  original_expected_penalty_inr: number;
  optimized_expected_penalty_inr: number;
  original_risk_exceed_pct: number;
  optimized_risk_exceed_pct: number;
  best_case_inr: number;
  worst_case_inr: number;
  cvar_95_inr: number;
  revision_allowed: boolean;
  lock_reason: string;
}

export interface OptimizationResponse {
  plant_id: number;
  plant_name: string;
  risk_preference: "CONSERVATIVE" | "BALANCED" | "AGGRESSIVE";
  original_total_penalty_inr: number;
  optimized_total_penalty_inr: number;
  expected_savings_inr: number;
  expected_savings_pct: number;
  cvar_95_inr: number;
  intervals: OptimizationInterval[];
  data_status: DataStatus;
  regulatory_note: string;
  forecast_explanation?: string;
}

export interface PenaltyRule {
  id: number;
  name: string;
  jurisdiction: string;
  tolerance_band_pct: number;
  under_injection_rate_inr_mwh: number;
  over_injection_rate_inr_mwh: number;
  acp_reference_inr_mwh: number;
  gate_closure_blocks: number;
  max_daily_revisions: number;
  is_default: boolean;
  notes?: string;
}

export interface UserAlert {
  id: number;
  plant_id: number | null;
  severity: string;
  category: string;
  title: string;
  message: string;
  is_acknowledged: boolean;
  data_status: DataStatus;
  created_at: string;
}

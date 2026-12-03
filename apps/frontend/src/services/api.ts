const API_BASE = import.meta.env.VITE_API_BASE_URL || "/api";

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem("solarcast_token");
  const headers: Record<string, string> = {
    ...(options.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...((options.headers as Record<string, string>) || {}),
  };

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(errText || `API Error ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  health: () => request<any>("/health"),
  login: (email: string, password: string) =>
    request<any>("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }),
  register: (email: string, full_name: string, password: string) =>
    request<any>("/auth/register", { method: "POST", body: JSON.stringify({ email, full_name, password }) }),

  getPlants: () => request<{ plants: any[] }>("/plants"),
  createPlant: (data: any) => request<any>("/plants", { method: "POST", body: JSON.stringify(data) }),
  deletePlant: (id: number) => request<any>(`/plants/${id}`, { method: "DELETE" }),
  getPlantGeneration: (id: number, limit = 96) => request<any>(`/plants/${id}/generation?limit=${limit}`),
  uploadPlantCsv: (id: number, file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return request<any>(`/plants/${id}/upload-generation`, { method: "POST", body: fd });
  },

  getMissions: () => request<any>("/satellites/missions"),
  getSatelliteObservations: (date?: string) =>
    request<any>(`/satellites/observations${date ? `?date=${date}` : ""}`),
  getSatelliteCoverage: (plantId: number) => request<any>(`/satellites/coverage?plant_id=${plantId}`),
  uploadSatelliteImage: (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return request<any>("/satellites/upload", { method: "POST", body: fd });
  },

  forecastClouds: (plant_id: number, shift_x = 10, shift_y = 4) =>
    request<any>("/cloud/forecast", { method: "POST", body: JSON.stringify({ plant_id, shift_x, shift_y }) }),

  getWeather: (plantId: number) => request<any>(`/weather?plant_id=${plantId}`),
  getWeatherForecast: (plantId: number) => request<any>(`/weather/forecast?plant_id=${plantId}`),

  forecastGeneration: (plant_id: number, use_live_weather = true, what_if_cloud_cover_pct?: number) =>
    request<any>("/forecast/generation", {
      method: "POST",
      body: JSON.stringify({ plant_id, use_live_weather, what_if_cloud_cover_pct }),
    }),
  getForecastMetrics: (plantId: number) => request<any>(`/forecast/metrics?plant_id=${plantId}`),

  getPenaltyRules: () => request<{ rules: any[] }>("/optimization/rules"),
  recommendCommitment: (payload: any) =>
    request<any>("/optimization/recommend", { method: "POST", body: JSON.stringify(payload) }),
  getFinancialImpact: (plantId: number) => request<any>(`/optimization/financial-impact?plant_id=${plantId}`),

  runBacktest: (payload: any) =>
    request<any>("/backtesting/run", { method: "POST", body: JSON.stringify(payload) }),
  getBacktestResults: (plantId?: number) =>
    request<any>(`/backtesting/results${plantId ? `?plant_id=${plantId}` : ""}`),

  getReports: () => request<any>("/reports"),
  generateReport: (plant_id: number, report_format: "pdf" | "csv", risk_preference = "BALANCED") =>
    request<any>("/reports/generate", {
      method: "POST",
      body: JSON.stringify({ plant_id, report_format, risk_preference }),
    }),

  getDataSources: () => request<any>("/data-quality/sources"),
  getAlerts: () => request<any>("/alerts"),
  ackAlert: (id: number) => request<any>(`/alerts/${id}/ack`, { method: "POST" }),
};

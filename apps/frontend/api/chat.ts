import { ToolLoopAgent, createAgentUIStreamResponse, isStepCount, tool } from "ai";
import { z } from "zod";

const BACKEND_API =
  process.env.SOLARCAST_BACKEND_URL ||
  process.env.VITE_API_BASE_URL ||
  "https://solarcast-ai-qqxr.onrender.com/api";

const solarMissionAgent = new ToolLoopAgent({
  model: "google/gemini-2.5-flash",
  instructions:
    "You are the SolarCast AI Mission Copilot. Help grid operators and solar analysts inspect 15-minute solar power forecasts, optical-flow cloud arrival ETAs, and CVaR-95 penalty optimization recommendations. Always distinguish Power (MW) from Energy (MWh) and clearly state whether data is LIVE, FORECAST, or SIMULATED.",
  stopWhen: isStepCount(5),
  tools: {
    getPlantForecast: tool({
      description: "Fetch the 8-interval (2-hour) 15-minute solar power forecast for a solar plant.",
      inputSchema: z.object({
        plantId: z.number().int().positive().describe("Numeric ID of the solar plant"),
      }),
      execute: async ({ plantId }) => {
        const res = await fetch(`${BACKEND_API}/forecast/generation`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ plant_id: plantId, use_live_weather: true }),
        });
        if (!res.ok) return { error: `Backend returned ${res.status}` };
        const data = await res.json();
        return {
          plant_name: data.plant_name,
          overall_confidence: data.overall_confidence,
          cloud_arrival_eta_minutes: data.cloud_arrival_eta_minutes,
          explanation_text: data.explanation_text,
          data_status: data.data_status,
          intervals: data.intervals,
        };
      },
    }),

    getCloudMotion: tool({
      description: "Run OpenCV Farneback optical flow cloud motion analysis and arrival countdown for a solar plant.",
      inputSchema: z.object({
        plantId: z.number().int().positive().describe("Numeric ID of the solar plant"),
      }),
      execute: async ({ plantId }) => {
        const res = await fetch(`${BACKEND_API}/cloud/forecast`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ plant_id: plantId, shift_x: 10, shift_y: 4 }),
        });
        if (!res.ok) return { error: `Backend returned ${res.status}` };
        const data = await res.json();
        return {
          plant_name: data.plant_name,
          cloud_cover_pct: data.detection?.cloud_cover_pct,
          cloud_density_class: data.detection?.cloud_density_class,
          speed_mps: data.motion?.speed_mps,
          direction_deg: data.motion?.direction_deg,
          arrival_eta_minutes: data.motion?.arrival_eta_minutes,
          data_status: data.detection?.data_status,
        };
      },
    }),

    recommendCommitment: tool({
      description: "Run Monte Carlo + CVaR-95 commitment optimization to minimize expected DSM penalty exposure.",
      inputSchema: z.object({
        plantId: z.number().int().positive().describe("Numeric ID of the solar plant"),
        riskPreference: z.enum(["CONSERVATIVE", "BALANCED", "AGGRESSIVE"]).default("BALANCED"),
      }),
      execute: async ({ plantId, riskPreference }) => {
        const res = await fetch(`${BACKEND_API}/optimization/recommend`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ plant_id: plantId, risk_preference: riskPreference, respect_gate_closure: true }),
        });
        if (!res.ok) return { error: `Backend returned ${res.status}` };
        const data = await res.json();
        return {
          plant_name: data.plant_name,
          risk_preference: data.risk_preference,
          original_total_penalty_inr: data.original_total_penalty_inr,
          optimized_total_penalty_inr: data.optimized_total_penalty_inr,
          expected_savings_inr: data.expected_savings_inr,
          cvar_95_inr: data.cvar_95_inr,
          regulatory_note: data.regulatory_note,
          data_status: data.data_status,
        };
      },
    }),
  },
});

export async function POST(request: Request) {
  if (!process.env.AI_GATEWAY_API_KEY && !process.env.VERCEL_OIDC_TOKEN) {
    return new Response(
      JSON.stringify({
        error: "AI Gateway credentials not configured. Set AI_GATEWAY_API_KEY or enable Vercel OIDC.",
      }),
      { status: 503, headers: { "Content-Type": "application/json" } }
    );
  }

  const { messages } = await request.json();

  return createAgentUIStreamResponse({
    agent: solarMissionAgent,
    uiMessages: messages,
  });
}

import { createAgentUIStreamResponse } from "ai";
import { solarMissionAgent } from "../src/lib/solarAgent";

export async function POST(request: Request) {
  if (!process.env.AI_GATEWAY_API_KEY && !process.env.VERCEL_OIDC_TOKEN) {
    return new Response(
      JSON.stringify({
        error: "AI Gateway credentials not configured. Set AI_GATEWAY_API_KEY locally or deploy to Vercel with OIDC.",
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

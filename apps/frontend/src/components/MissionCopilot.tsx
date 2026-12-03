import React, { useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { Bot, Send, Sparkles, X } from "lucide-react";
import { useMissionStore } from "../store/useMissionStore";

export const MissionCopilot: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const { selectedPlantId } = useMissionStore();

  const { messages, sendMessage, status, error } = useChat({
    transport: new DefaultChatTransport({ api: "/api/chat" }),
  });

  const isBusy = status === "streaming" || status === "submitted";

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isBusy) return;
    sendMessage({ text: `[Active Plant ID: ${selectedPlantId}] ${trimmed}` });
    setInput("");
  };

  return (
    <>
      <button
        onClick={() => setOpen(!open)}
        className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#2878C7] text-white text-xs font-semibold shadow-lg hover:bg-[#0868C5] transition"
      >
        <Bot className="w-4 h-4" />
        <span>AI Copilot</span>
      </button>

      {open && (
        <div className="fixed bottom-16 right-4 sm:right-5 z-50 w-[360px] max-w-[calc(100vw-2rem)] h-[min(480px,calc(100dvh-6rem))] glass-panel-elevated flex flex-col overflow-hidden">
          <div className="px-4 py-3 border-b border-[#D8E1EB] bg-[#10243A] text-white flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-display font-semibold">
              <Sparkles className="w-4 h-4 text-[#E5AD43]" />
              SolarCast AI Copilot (Vercel AI SDK)
            </div>
            <button onClick={() => setOpen(false)} className="text-[#AAB9CA] hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 p-3 overflow-y-auto space-y-2.5 bg-[#F7F9FC] text-xs">
            {messages.length === 0 && (
              <div className="p-3 rounded-xl bg-white border border-[#D8E1EB] text-[#536579] space-y-1.5">
                <div className="font-semibold text-[#172B43]">Ask the Mission Copilot:</div>
                <p>“What is the 2-hour forecast and cloud arrival ETA for Plant {selectedPlantId}?”</p>
                <p>“Recommend a conservative commitment schedule.”</p>
              </div>
            )}

            {messages.map((m) => (
              <div
                key={m.id}
                className={`p-2.5 rounded-xl border ${
                  m.role === "user"
                    ? "ml-6 bg-[#2878C7] text-white border-[#2878C7]"
                    : "mr-4 bg-white text-[#172B43] border-[#D8E1EB]"
                }`}
              >
                {m.parts.map((part, idx) => {
                  if (part.type === "text") {
                    return <div key={idx} className="whitespace-pre-wrap leading-relaxed">{part.text}</div>;
                  }
                  if (part.type.startsWith("tool-")) {
                    return (
                      <div key={idx} className="mt-1 px-2 py-1 rounded bg-[#F3F6FA] border border-[#D8E1EB] font-mono text-[10px] text-[#20A69A]">
                        Tool: {part.type.replace("tool-", "")}
                      </div>
                    );
                  }
                  return null;
                })}
              </div>
            ))}

            {error && (
              <div className="p-2.5 rounded-xl bg-[#D95C63]/10 border border-[#D95C63]/40 text-[#D95C63] text-[11px]">
                {error.message || "AI Gateway unavailable locally. Set AI_GATEWAY_API_KEY or deploy to Vercel."}
              </div>
            )}
          </div>

          <form onSubmit={handleSubmit} className="p-2.5 border-t border-[#D8E1EB] bg-white flex items-center gap-2">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about clouds, MW forecast, or CVaR..."
              className="flex-1 rounded-lg bg-[#F7F9FC] border border-[#D8E1EB] px-3 py-2 text-xs text-[#172B43] focus:outline-none focus:border-[#2878C7]"
            />
            <button
              type="submit"
              disabled={isBusy}
              className="p-2 rounded-lg bg-[#2878C7] text-white hover:bg-[#0868C5] disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}
    </>
  );
};

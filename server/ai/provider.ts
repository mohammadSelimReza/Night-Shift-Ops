// Anthropic-style /v1/messages client (Puku by default), same contract as EduFlow's aiClient.
export interface ChatMessage { role: "system" | "user" | "assistant"; content: string }

const TIMEOUT_MS = 30_000;
const API_VERSION = "2023-06-01";
const env = (k: string) => process.env[k]?.trim() ?? "";

export const isAiConfigured = (): boolean => Boolean(env("AI_BASE_URL") && env("AI_API_KEY") && env("AI_MODEL"));

/** The provider ignores system prompts, so they ride in the first user message. */
function foldSystem(messages: ChatMessage[]) {
  const system = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
  const rest = messages.filter((m) => m.role !== "system").map((m) => ({ ...m }));
  if (!system) return rest;
  const prefix = `<system_instructions>\n${system}\n</system_instructions>\n\n`;
  const first = rest.find((m) => m.role === "user");
  if (first) first.content = prefix + first.content;
  else rest.unshift({ role: "user", content: prefix });
  return rest;
}

const FRIENDLY: Record<number, string> = {
  401: "AI API key is invalid. Please check the AI settings.",
  403: "AI API key is invalid. Please check the AI settings.",
  404: "The configured AI model is unavailable. Please check the AI settings.",
  429: "AI usage limit reached. Please try again later.",
};

export async function chat(messages: ChatMessage[], maxTokens = 300): Promise<string> {
  if (!isAiConfigured()) throw new Error("AI is not configured.");
  const res = await fetch(`${env("AI_BASE_URL").replace(/\/+$/, "")}/v1/messages`, {
    method: "POST",
    headers: { "x-api-key": env("AI_API_KEY"), "anthropic-version": API_VERSION, "Content-Type": "application/json" },
    body: JSON.stringify({ model: env("AI_MODEL"), messages: foldSystem(messages), max_tokens: maxTokens }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  }).catch(() => { throw new Error("AI service is unavailable. Please try again later."); });
  if (!res.ok) throw new Error(FRIENDLY[res.status] ?? "AI service is unavailable. Please try again later.");
  const data: any = await res.json().catch(() => null);
  const text = (Array.isArray(data?.content) ? data.content : []).filter((b: any) => b?.type === "text").map((b: any) => b.text).join("");
  if (!text.trim()) throw new Error("AI returned an empty response.");
  return text;
}

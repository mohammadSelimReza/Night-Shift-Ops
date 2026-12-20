import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { chat, isAiConfigured } from "./provider";

const ENV = { AI_BASE_URL: "https://ai.example/", AI_API_KEY: "sk-test-123", AI_MODEL: "puku-ai-2.7" };

describe("AI provider", () => {
  beforeEach(() => Object.assign(process.env, ENV));
  afterEach(() => { vi.unstubAllGlobals(); for (const k of Object.keys(ENV)) delete process.env[k]; });

  it("is configured only when base URL, key and model are all set", () => {
    expect(isAiConfigured()).toBe(true);
    delete process.env.AI_API_KEY;
    expect(isAiConfigured()).toBe(false);
  });

  it("posts an Anthropic-style request with the system prompt folded into the first user message", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ content: [{ type: "text", text: "Hi " }, { type: "text", text: "there" }] })));
    vi.stubGlobal("fetch", fetchMock);
    const answer = await chat([{ role: "system", content: "Be brief." }, { role: "user", content: "Help" }], 200);
    expect(answer).toBe("Hi there");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://ai.example/v1/messages");
    expect(init.headers).toMatchObject({ "x-api-key": "sk-test-123", "anthropic-version": "2023-06-01" });
    const body = JSON.parse(init.body);
    expect(body).toMatchObject({ model: "puku-ai-2.7", max_tokens: 200 });
    expect(body.messages).toEqual([{ role: "user", content: "<system_instructions>\nBe brief.\n</system_instructions>\n\nHelp" }]);
  });

  it("turns 429 into a friendly error without leaking the provider body", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("account acct_secret over quota", { status: 429 })));
    const err = await chat([{ role: "user", content: "x" }]).catch((e) => e);
    expect(err.message).toBe("AI usage limit reached. Please try again later.");
    expect(err.message).not.toContain("acct_secret");
  });
});

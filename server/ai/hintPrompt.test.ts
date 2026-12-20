import { describe, it, expect } from "vitest";
import { buildHintMessages } from "./hintPrompt";
import { testQuest } from "../game/testQuest";

const input = (level: 1 | 2 | 3) => ({
  quest: testQuest(), level,
  openObjectives: [{ id: "b", label: "Create group ops with GID 2000" }],
  recentCommands: ["sudo groupadd ops"], recentOutput: "groupadd: group 'ops' already exists",
});

describe("buildHintMessages", () => {
  it("includes the open objectives, recent commands and output", () => {
    const text = buildHintMessages(input(1)).map((m) => m.content).join("\n");
    expect(text).toContain("Create group ops with GID 2000");
    expect(text).toContain("sudo groupadd ops");
    expect(text).toContain("already exists");
  });

  it("states the ladder level and forbids full solutions below level 3", () => {
    const system = buildHintMessages(input(2))[0].content;
    expect(system).toMatch(/level 2/i);
    expect(system).toMatch(/never .*complete command/i);
  });

  it("asks for a different example case at level 3", () => {
    expect(buildHintMessages(input(3))[0].content).toMatch(/different user or group/i);
  });

  it("never contains the API key", () => {
    process.env.AI_API_KEY = "sk-should-not-leak";
    expect(JSON.stringify(buildHintMessages(input(1)))).not.toContain("sk-should-not-leak");
    delete process.env.AI_API_KEY;
  });
});

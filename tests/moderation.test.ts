import { describe, expect, it } from "vitest";
import { MAX_MESSAGE_LENGTH, screenMessage } from "../src/lib/moderation";

describe("screenMessage", () => {
  it("accepts normal chat and collapses whitespace", () => {
    const r = screenMessage("  gg   wp  ");
    expect(r).toEqual({ ok: true, text: "gg wp" });
  });

  it("strips control characters", () => {
    const r = screenMessage("hello\u0000world\u0007");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.text).toBe("hello world");
  });

  it("rejects empty and overlong messages", () => {
    expect(screenMessage("   ").ok).toBe(false);
    expect(screenMessage("x".repeat(MAX_MESSAGE_LENGTH + 1)).ok).toBe(false);
    expect(screenMessage("x".repeat(MAX_MESSAGE_LENGTH)).ok).toBe(true);
  });

  it("blocks listed terms as whole words only", () => {
    expect(screenMessage("you are an idiot").ok).toBe(false);
    expect(screenMessage("this game is stupid").ok).toBe(false);
    // Whole-word match: a word that merely contains the letters passes.
    expect(screenMessage("idiotically fast speedrun").ok).toBe(true);
  });
});

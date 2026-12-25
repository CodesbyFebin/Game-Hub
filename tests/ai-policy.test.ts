import { describe, expect, it } from "vitest";
import { budgetVerdict, estimateTokens, type BudgetLimits, type BudgetSnapshot } from "../src/lib/ai-policy";

const limits: BudgetLimits = { dailyTokensPerUser: 1000, dailyRequestsPerUser: 5, dailyTokensGlobal: 10_000 };

function snap(partial: Partial<BudgetSnapshot> = {}): BudgetSnapshot {
  return { day: "2026-12-26", userTokens: 0, userRequests: 0, globalTokens: 0, ...partial };
}

describe("budgetVerdict", () => {
  it("allows a fresh user and reports remaining tokens", () => {
    const v = budgetVerdict(snap(), limits);
    expect(v.allowed).toBe(true);
    if (v.allowed) expect(v.remainingTokens).toBe(1000);
  });

  it("blocks at the request limit (boundary: equal to limit)", () => {
    const v = budgetVerdict(snap({ userRequests: 5 }), limits);
    expect(v.allowed).toBe(false);
    if (!v.allowed) expect(v.reason).toBe("user_requests");
  });

  it("blocks at the per-user token limit", () => {
    const v = budgetVerdict(snap({ userTokens: 1000 }), limits);
    expect(v.allowed).toBe(false);
    if (!v.allowed) expect(v.reason).toBe("user_tokens");
  });

  it("blocks when the shared global budget is spent", () => {
    const v = budgetVerdict(snap({ globalTokens: 10_000 }), limits);
    expect(v.allowed).toBe(false);
    if (!v.allowed) expect(v.reason).toBe("global_tokens");
  });

  it("allows one token short of every limit", () => {
    const v = budgetVerdict(snap({ userTokens: 999, userRequests: 4, globalTokens: 9999 }), limits);
    expect(v.allowed).toBe(true);
  });
});

describe("estimateTokens", () => {
  it("rounds up characters / 4", () => {
    expect(estimateTokens("")).toBe(0);
    expect(estimateTokens("abcd")).toBe(1);
    expect(estimateTokens("abcde")).toBe(2);
  });
});

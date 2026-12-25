import { db } from "./db";
import { budgetVerdict, estimateTokens, type BudgetLimits, type BudgetSnapshot } from "./ai-policy";
import { AI_LIMITS } from "./env";
import { istDateKey } from "./time";

export function aiDayKey(now = new Date()): string {
  return istDateKey(now); // AI budgets reset at midnight IST
}

export function currentLimits(): BudgetLimits {
  return {
    dailyTokensPerUser: AI_LIMITS.dailyTokensPerUser,
    dailyRequestsPerUser: AI_LIMITS.dailyRequestsPerUser,
    dailyTokensGlobal: AI_LIMITS.dailyTokensGlobal
  };
}

export async function getBudgetSnapshot(userId: string, day = aiDayKey()): Promise<BudgetSnapshot> {
  const [mine, global] = await Promise.all([
    db.aiDailyUsage.findUnique({ where: { userId_day: { userId, day } } }),
    db.aiDailyUsage.aggregate({ where: { day }, _sum: { totalTokens: true } })
  ]);
  return {
    day,
    userTokens: mine?.totalTokens ?? 0,
    userRequests: mine?.requests ?? 0,
    globalTokens: global._sum.totalTokens ?? 0
  };
}

export async function checkBudget(userId: string) {
  const snapshot = await getBudgetSnapshot(userId);
  return { snapshot, verdict: budgetVerdict(snapshot, currentLimits()) };
}

export type UsageRecord = {
  userId: string;
  model: string;
  status: "ok" | "error" | "timeout";
  promptTokens?: number;
  completionTokens?: number;
  latencyMs?: number;
  /** Fallback text used to estimate tokens when the provider omits usage. */
  promptText?: string;
  replyText?: string;
};

/** Append one row to the auditable ledger and roll up the daily aggregate. */
export async function recordAiUsage(record: UsageRecord): Promise<{ totalTokens: number }> {
  const day = aiDayKey();
  const promptTokens = record.promptTokens ?? (record.promptText ? estimateTokens(record.promptText) : 0);
  const completionTokens = record.completionTokens ?? (record.replyText ? estimateTokens(record.replyText) : 0);
  const totalTokens = promptTokens + completionTokens;

  await db.$transaction([
    db.aiRequest.create({
      data: {
        userId: record.userId,
        model: record.model,
        status: record.status,
        promptTokens,
        completionTokens,
        totalTokens,
        latencyMs: record.latencyMs ?? 0,
        day
      }
    }),
    db.aiDailyUsage.upsert({
      where: { userId_day: { userId: record.userId, day } },
      create: { userId: record.userId, day, requests: 1, totalTokens },
      update: { requests: { increment: 1 }, totalTokens: { increment: totalTokens } }
    })
  ]);

  return { totalTokens };
}

// Pure AI budget rules: daily per-user and global token caps.

export type BudgetSnapshot = {
  day: string;
  userTokens: number;
  userRequests: number;
  globalTokens: number;
};

export type BudgetLimits = {
  dailyTokensPerUser: number;
  dailyRequestsPerUser: number;
  dailyTokensGlobal: number;
};

export type BudgetVerdict =
  | { allowed: true; remainingTokens: number }
  | { allowed: false; reason: "user_requests" | "user_tokens" | "global_tokens"; message: string };

export function budgetVerdict(snapshot: BudgetSnapshot, limits: BudgetLimits): BudgetVerdict {
  if (snapshot.userRequests >= limits.dailyRequestsPerUser) {
    return { allowed: false, reason: "user_requests", message: `Daily AI request limit reached (${limits.dailyRequestsPerUser}). Try again after midnight IST.` };
  }
  if (snapshot.userTokens >= limits.dailyTokensPerUser) {
    return { allowed: false, reason: "user_tokens", message: "Daily AI token budget reached. Try again after midnight IST." };
  }
  if (snapshot.globalTokens >= limits.dailyTokensGlobal) {
    return { allowed: false, reason: "global_tokens", message: "The shared AI budget for today is used up. Try again after midnight IST." };
  }
  return { allowed: true, remainingTokens: Math.max(0, limits.dailyTokensPerUser - snapshot.userTokens) };
}

/** Rough token estimate used when the provider omits usage data. */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

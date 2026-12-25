import { db } from "./db";
import { evaluateBucket, retryAfterSeconds, type BucketDecision } from "./rate-limit-policy";

/**
 * Consume one unit from a durable fixed-window bucket stored in the database.
 * Survives restarts and works across serverless instances sharing the database.
 */
export async function consumeRateLimit(key: string, limit: number, windowMs: number): Promise<BucketDecision> {
  const now = new Date();
  return db.$transaction(async (tx) => {
    const bucket = await tx.rateLimitBucket.findUnique({ where: { key } });
    const decision = evaluateBucket(bucket, limit, now, windowMs);

    if (decision.fresh) {
      await tx.rateLimitBucket.upsert({
        where: { key },
        create: { key, count: decision.count, windowStart: now, expiresAt: decision.resetAt },
        update: { count: decision.count, windowStart: now, expiresAt: decision.resetAt }
      });
    } else if (decision.allowed) {
      await tx.rateLimitBucket.update({ where: { key }, data: { count: decision.count } });
    }
    return decision;
  });
}

/** Headers to attach to a 429 response. */
export function rateLimitHeaders(decision: BucketDecision, now = new Date()): Record<string, string> {
  return {
    "Retry-After": String(retryAfterSeconds(decision.resetAt, now)),
    "X-RateLimit-Limit": String(decision.limit),
    "X-RateLimit-Remaining": String(decision.remaining),
    "X-RateLimit-Reset": String(Math.floor(decision.resetAt.getTime() / 1000))
  };
}

/** Delete buckets that expired more than an hour ago. Called opportunistically. */
export async function pruneExpiredBuckets(now = new Date()): Promise<void> {
  try {
    await db.rateLimitBucket.deleteMany({ where: { expiresAt: { lt: new Date(now.getTime() - 60 * 60_000) } } });
  } catch (err) {
    console.error("Rate limit prune failed:", err instanceof Error ? err.message : err);
  }
}

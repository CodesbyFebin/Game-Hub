// Pure fixed-window rate limit arithmetic. No I/O, so it is unit-testable.

export type BucketState = { count: number; expiresAt: Date } | null;

export type BucketDecision = {
  allowed: boolean;
  count: number;
  remaining: number;
  limit: number;
  resetAt: Date;
  /** True when this call opens a fresh window. */
  fresh: boolean;
};

export function evaluateBucket(bucket: BucketState, limit: number, now: Date, windowMs: number): BucketDecision {
  const freshWindow = new Date(now.getTime() + windowMs);

  if (!bucket || bucket.expiresAt.getTime() <= now.getTime()) {
    const allowed = limit > 0;
    return { allowed, count: allowed ? 1 : 0, remaining: Math.max(0, limit - 1), limit, resetAt: freshWindow, fresh: true };
  }

  const count = bucket.count;
  if (count >= limit) {
    return { allowed: false, count, remaining: 0, limit, resetAt: bucket.expiresAt, fresh: false };
  }
  return { allowed: true, count: count + 1, remaining: Math.max(0, limit - (count + 1)), limit, resetAt: bucket.expiresAt, fresh: false };
}

export function rateLimitKey(scope: string, id: string): string {
  return `${scope}:${id}`;
}

export function retryAfterSeconds(resetAt: Date, now: Date): number {
  return Math.max(1, Math.ceil((resetAt.getTime() - now.getTime()) / 1000));
}

// Server-authoritative points ledger + signed achievement receipts (RC5).

import { randomBytes, randomUUID } from "node:crypto";
import { db } from "./db";
import { signReceipt, type ReceiptPayload } from "./receipts";

export const POINTS = {
  rsvp: 50,
  firstMessage: 10,
  firstAiRequest: 20,
  firstMatch: 30
} as const;

let devSecret: string | null = null;

/** RECEIPT_SECRET in production; a random per-process secret in dev (receipts then expire with the process). */
function receiptSecretOrNull(): string | null {
  const fromEnv = process.env.RECEIPT_SECRET;
  if (fromEnv && fromEnv.length >= 16) return fromEnv;
  if (process.env.NODE_ENV === "production") {
    console.error("RECEIPT_SECRET is not set: achievement receipts are issued unsigned.");
    return null;
  }
  devSecret ??= randomBytes(32).toString("hex");
  return devSecret;
}

export async function getBalance(userId: string): Promise<number> {
  const sum = await db.pointsEntry.aggregate({ where: { userId }, _sum: { delta: true } });
  return sum._sum.delta ?? 0;
}

export type AwardResult = {
  awarded: boolean;
  balance: number;
  receipt?: ReceiptPayload & { signature: string };
};

/**
 * Award points once per idempotency key and issue a signed receipt.
 * Safe to call from several places: a repeat call is a no-op.
 */
export async function awardAchievement(
  userId: string,
  input: { achievement: string; points: number; idempotencyKey: string; refId?: string }
): Promise<AwardResult> {
  const existing = await db.pointsEntry.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
  if (existing) return { awarded: false, balance: await getBalance(userId) };

  const receiptId = randomUUID();
  const issuedAt = new Date();
  const payload: ReceiptPayload = {
    receiptId,
    userId,
    achievement: input.achievement,
    points: input.points,
    issuedAt: issuedAt.toISOString()
  };
  const secret = receiptSecretOrNull();
  const signature = secret ? signReceipt(payload, secret) : null;

  const writes = [
    db.pointsEntry.create({
      data: {
        userId,
        delta: input.points,
        reason: input.achievement,
        refId: input.refId ?? null,
        idempotencyKey: input.idempotencyKey
      }
    })
  ];
  if (signature) {
    writes.push(
      db.achievementReceipt.create({
        data: { id: receiptId, userId, achievement: input.achievement, points: input.points, issuedAt, signature }
      }) as never
    );
  }

  try {
    await db.$transaction(writes);
  } catch (err) {
    // A concurrent call with the same key won the race: treat as already awarded.
    const raced = await db.pointsEntry.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
    if (raced) return { awarded: false, balance: await getBalance(userId) };
    throw err;
  }

  return {
    awarded: true,
    balance: await getBalance(userId),
    receipt: signature ? { ...payload, signature } : undefined
  };
}

export async function getRewards(userId: string) {
  const [balance, entries, receipts] = await Promise.all([
    getBalance(userId),
    db.pointsEntry.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 20 }),
    db.achievementReceipt.findMany({ where: { userId }, orderBy: { issuedAt: "desc" }, take: 20 })
  ]);
  return {
    balance,
    entries: entries.map((e) => ({ id: e.id, delta: e.delta, reason: e.reason, refId: e.refId, createdAt: e.createdAt.toISOString() })),
    receipts: receipts.map((r) => ({
      receiptId: r.id,
      achievement: r.achievement,
      points: r.points,
      issuedAt: r.issuedAt.toISOString(),
      signature: r.signature
    }))
  };
}

/** Fire-and-forget award for request handlers: a reward failure never fails the request. */
export async function safeAward(
  userId: string,
  input: { achievement: string; points: number; idempotencyKey: string; refId?: string }
): Promise<void> {
  try {
    await awardAchievement(userId, input);
  } catch (err) {
    console.error("Reward award failed:", err instanceof Error ? err.message : err);
  }
}

// Signed achievement receipts (RC5). Pure crypto so it can be verified anywhere.

import { createHmac, timingSafeEqual } from "node:crypto";

export type ReceiptPayload = {
  receiptId: string;
  userId: string;
  achievement: string;
  points: number;
  issuedAt: string;
};

export function canonicalReceipt(p: ReceiptPayload): string {
  return [p.receiptId, p.userId, p.achievement, p.points, p.issuedAt].join("|");
}

export function signReceipt(p: ReceiptPayload, secret: string): string {
  return createHmac("sha256", secret).update(canonicalReceipt(p)).digest("hex");
}

export function verifyReceipt(p: ReceiptPayload, signature: string, secret: string): boolean {
  if (!/^[0-9a-f]{64}$/i.test(signature)) return false;
  const expected = Buffer.from(signReceipt(p, secret), "hex");
  const given = Buffer.from(signature, "hex");
  return expected.length === given.length && timingSafeEqual(expected, given);
}

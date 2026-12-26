import { describe, expect, it } from "vitest";
import { canonicalReceipt, signReceipt, verifyReceipt, type ReceiptPayload } from "../src/lib/receipts";

const payload: ReceiptPayload = {
  receiptId: "3f1c0a5e-0000-4000-8000-000000000001",
  userId: "user-1",
  achievement: "event-rsvp",
  points: 50,
  issuedAt: "2026-12-26T10:00:00.000Z"
};
const SECRET = "test-secret-value-1234567890";

describe("achievement receipts", () => {
  it("signs deterministically and verifies", () => {
    const signature = signReceipt(payload, SECRET);
    expect(signature).toMatch(/^[0-9a-f]{64}$/);
    expect(signReceipt(payload, SECRET)).toBe(signature);
    expect(verifyReceipt(payload, signature, SECRET)).toBe(true);
  });

  it("fails when any field is altered", () => {
    const signature = signReceipt(payload, SECRET);
    expect(verifyReceipt({ ...payload, points: 5000 }, signature, SECRET)).toBe(false);
    expect(verifyReceipt({ ...payload, userId: "user-2" }, signature, SECRET)).toBe(false);
    expect(verifyReceipt({ ...payload, achievement: "other" }, signature, SECRET)).toBe(false);
  });

  it("fails with a different secret and rejects malformed signatures", () => {
    const signature = signReceipt(payload, SECRET);
    expect(verifyReceipt(payload, signature, "another-secret-1234567890")).toBe(false);
    expect(verifyReceipt(payload, "not-hex", SECRET)).toBe(false);
    expect(verifyReceipt(payload, "", SECRET)).toBe(false);
  });

  it("canonical form joins the five fields with pipes", () => {
    expect(canonicalReceipt(payload)).toBe(`${payload.receiptId}|${payload.userId}|${payload.achievement}|${payload.points}|${payload.issuedAt}`);
  });
});

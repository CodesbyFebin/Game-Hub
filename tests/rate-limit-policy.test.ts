import { describe, expect, it } from "vitest";
import { evaluateBucket, rateLimitKey, retryAfterSeconds } from "../src/lib/rate-limit-policy";

const WINDOW = 60_000;
const NOW = new Date("2026-12-26T10:00:00Z");

describe("evaluateBucket", () => {
  it("opens a fresh window when no bucket exists", () => {
    const d = evaluateBucket(null, 3, NOW, WINDOW);
    expect(d.allowed).toBe(true);
    expect(d.count).toBe(1);
    expect(d.remaining).toBe(2);
    expect(d.fresh).toBe(true);
    expect(d.resetAt.getTime()).toBe(NOW.getTime() + WINDOW);
  });

  it("allows exactly `limit` requests then blocks the next one", () => {
    const bucket = { count: 2, expiresAt: new Date(NOW.getTime() + 1000) };
    const third = evaluateBucket(bucket, 3, NOW, WINDOW);
    expect(third.allowed).toBe(true);
    expect(third.count).toBe(3);
    expect(third.remaining).toBe(0);
    expect(third.fresh).toBe(false);

    const fourth = evaluateBucket({ count: 3, expiresAt: bucket.expiresAt }, 3, NOW, WINDOW);
    expect(fourth.allowed).toBe(false);
    expect(fourth.count).toBe(3);
    expect(fourth.resetAt.getTime()).toBe(bucket.expiresAt.getTime());
  });

  it("resets once the window has expired (boundary: expiresAt == now)", () => {
    const expired = { count: 99, expiresAt: new Date(NOW.getTime()) };
    const d = evaluateBucket(expired, 3, NOW, WINDOW);
    expect(d.allowed).toBe(true);
    expect(d.count).toBe(1);
    expect(d.fresh).toBe(true);
  });

  it("does not reset one millisecond before expiry", () => {
    const almost = { count: 3, expiresAt: new Date(NOW.getTime() + 1) };
    expect(evaluateBucket(almost, 3, NOW, WINDOW).allowed).toBe(false);
  });

  it("blocks everything when the limit is zero", () => {
    expect(evaluateBucket(null, 0, NOW, WINDOW).allowed).toBe(false);
  });

  it("builds stable keys and Retry-After seconds", () => {
    expect(rateLimitKey("ai", "user:abc")).toBe("ai:user:abc");
    expect(retryAfterSeconds(new Date(NOW.getTime() + 1500), NOW)).toBe(2);
    expect(retryAfterSeconds(new Date(NOW.getTime() - 5000), NOW)).toBe(1);
  });
});

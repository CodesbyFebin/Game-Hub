// Integration test against a real (temporary) SQLite database.
// Proves the persistence layer: sessions, wishlist/cart/RSVP toggles,
// chat messages and the AI token ledger + budget gate.

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { execSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const dir = mkdtempSync(path.join(tmpdir(), "gamehub-rc1-"));
const databaseUrl = "file:" + path.join(dir, "test.db");

type Libs = {
  db: (typeof import("../../src/lib/db"))["db"];
  auth: typeof import("../../src/lib/auth");
  password: typeof import("../../src/lib/password");
  budget: typeof import("../../src/lib/ai-budget");
  userData: typeof import("../../src/lib/user-data");
};

let lib: Libs;
let userId = "";

beforeAll(async () => {
  process.env.DATABASE_URL = databaseUrl;
  execSync("npx prisma db push --skip-generate", { env: { ...process.env, DATABASE_URL: databaseUrl }, stdio: "ignore" });
  lib = {
    db: (await import("../../src/lib/db")).db,
    auth: await import("../../src/lib/auth"),
    password: await import("../../src/lib/password"),
    budget: await import("../../src/lib/ai-budget"),
    userData: await import("../../src/lib/user-data")
  };
  const user = await lib.db.user.create({
    data: { name: "Integration Tester", email: "it@example.com", passwordHash: await lib.password.hashPassword("longpassword1") }
  });
  userId = user.id;
}, 120_000);

afterAll(async () => {
  await lib?.db.$disconnect();
  rmSync(dir, { recursive: true, force: true });
});

describe("sessions", () => {
  it("stores only a hash of the token and honours expiry", async () => {
    const { token, expiresAt } = await lib.auth.createSession(userId, { ip: "127.0.0.1" });
    const row = await lib.db.session.findUnique({ where: { tokenHash: lib.auth.hashSessionToken(token) } });
    expect(row).not.toBeNull();
    expect(row!.tokenHash).not.toBe(token);
    expect(row!.userId).toBe(userId);
    expect(row!.expiresAt.getTime()).toBe(expiresAt.getTime());
    expect(row!.expiresAt.getTime()).toBeGreaterThan(Date.now());

    // A wrong token matches no session.
    const miss = await lib.db.session.findUnique({ where: { tokenHash: lib.auth.hashSessionToken("not-a-real-token") } });
    expect(miss).toBeNull();
  });
});

describe("persistent user collections", () => {
  it("toggles wishlist and cart idempotently per user", async () => {
    expect(await lib.userData.toggleGame(userId, "wishlist", 2)).toEqual([2]);
    expect(await lib.userData.toggleGame(userId, "wishlist", 5)).toEqual([2, 5]);
    expect(await lib.userData.toggleGame(userId, "wishlist", 2)).toEqual([5]);

    expect(await lib.userData.toggleGame(userId, "cart", 4)).toEqual([4]);
    expect(await lib.userData.listGameIds(userId, "cart")).toEqual([4]);
    expect(await lib.userData.listGameIds(userId, "wishlist")).toEqual([5]);
  });

  it("toggles RSVPs", async () => {
    expect(await lib.userData.toggleRsvp(userId, "arena-daily-cup")).toEqual(["arena-daily-cup"]);
    expect(await lib.userData.toggleRsvp(userId, "arena-daily-cup")).toEqual([]);
  });

  it("stores chat messages per channel in order", async () => {
    await lib.userData.createMessage(userId, "general", "first");
    await lib.userData.createMessage(userId, "general", "second");
    await lib.userData.createMessage(userId, "game-chat", "elsewhere");
    const general = await lib.userData.listMessages("general");
    expect(general.map((m) => m.text)).toEqual(["first", "second"]);
    expect(general[0].user).toBe("Integration Tester");
  });
});

describe("AI token ledger and budget", () => {
  it("records usage and blocks once the per-user request budget is spent", async () => {
    const limits = lib.budget.currentLimits();
    const before = await lib.budget.getBudgetSnapshot(userId);
    expect(before.userRequests).toBe(0);

    await lib.budget.recordAiUsage({ userId, model: "sarvam-105b-conversations", status: "ok", promptTokens: 10, completionTokens: 5 });
    const after = await lib.budget.getBudgetSnapshot(userId);
    expect(after.userRequests).toBe(1);
    expect(after.userTokens).toBe(15);

    const ledger = await lib.db.aiRequest.findMany({ where: { userId } });
    expect(ledger).toHaveLength(1);
    expect(ledger[0].totalTokens).toBe(15);

    // Simulate the rest of today's request allowance being used up.
    await lib.db.aiDailyUsage.update({
      where: { userId_day: { userId, day: before.day } },
      data: { requests: limits.dailyRequestsPerUser }
    });
    const { verdict } = await lib.budget.checkBudget(userId);
    expect(verdict.allowed).toBe(false);
    if (!verdict.allowed) expect(verdict.reason).toBe("user_requests");
  });

  it("estimates tokens when the provider omits usage", async () => {
    const fresh = await lib.db.user.create({
      data: { name: "No Usage", email: "nousage@example.com", passwordHash: "x" }
    });
    const { totalTokens } = await lib.budget.recordAiUsage({
      userId: fresh.id,
      model: "sarvam-105b-conversations",
      status: "ok",
      promptText: "12345678",
      replyText: "1234"
    });
    expect(totalTokens).toBe(3);
  });
});

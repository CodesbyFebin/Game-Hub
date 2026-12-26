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
  library: typeof import("../../src/lib/library");
  rewards: typeof import("../../src/lib/rewards");
  matchmaking: typeof import("../../src/lib/matchmaking");
  receipts: typeof import("../../src/lib/receipts");
};

let lib: Libs;
let userId = "";

beforeAll(async () => {
  process.env.DATABASE_URL = databaseUrl;
  process.env.RECEIPT_SECRET = "integration-secret-1234567890";
  execSync("npx prisma db push --skip-generate", { env: { ...process.env, DATABASE_URL: databaseUrl }, stdio: "ignore" });
  lib = {
    db: (await import("../../src/lib/db")).db,
    auth: await import("../../src/lib/auth"),
    password: await import("../../src/lib/password"),
    budget: await import("../../src/lib/ai-budget"),
    userData: await import("../../src/lib/user-data"),
    library: await import("../../src/lib/library"),
    rewards: await import("../../src/lib/rewards"),
    matchmaking: await import("../../src/lib/matchmaking"),
    receipts: await import("../../src/lib/receipts")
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

describe("personal library (RC2)", () => {
  it("adds and removes catalog titles per user", async () => {
    expect(await lib.library.toggleLibraryItem(userId, 1)).toEqual([1]);
    expect(await lib.library.toggleLibraryItem(userId, 3)).toEqual([1, 3]);
    expect(await lib.library.toggleLibraryItem(userId, 1)).toEqual([3]);
    expect(await lib.library.listLibrary(userId)).toEqual([3]);
  });
});

describe("points ledger and signed receipts (RC5)", () => {
  it("awards once per idempotency key and issues a verifiable receipt", async () => {
    const first = await lib.rewards.awardAchievement(userId, {
      achievement: "event-rsvp",
      points: 50,
      idempotencyKey: `rsvp:${userId}:arena-daily-cup`,
      refId: "arena-daily-cup"
    });
    expect(first.awarded).toBe(true);
    expect(first.balance).toBe(50);
    expect(first.receipt).toBeDefined();

    const receipt = first.receipt!;
    expect(lib.receipts.verifyReceipt(receipt, receipt.signature, process.env.RECEIPT_SECRET!)).toBe(true);
    expect(lib.receipts.verifyReceipt({ ...receipt, points: 500 }, receipt.signature, process.env.RECEIPT_SECRET!)).toBe(false);

    const again = await lib.rewards.awardAchievement(userId, {
      achievement: "event-rsvp",
      points: 50,
      idempotencyKey: `rsvp:${userId}:arena-daily-cup`
    });
    expect(again.awarded).toBe(false);
    expect(again.balance).toBe(50);

    const summary = await lib.rewards.getRewards(userId);
    expect(summary.balance).toBe(50);
    expect(summary.entries).toHaveLength(1);
    expect(summary.receipts).toHaveLength(1);
    expect(summary.receipts[0].achievement).toBe("event-rsvp");
  });

  it("sums multiple awards into the balance", async () => {
    await lib.rewards.awardAchievement(userId, { achievement: "first-message", points: 10, idempotencyKey: `first-message:${userId}` });
    expect(await lib.rewards.getBalance(userId)).toBe(60);
  });
});

describe("matchmaking (RC4)", () => {
  it("queues one player, then pairs the second with them", async () => {
    const other = await lib.db.user.create({ data: { name: "Opponent", email: "opponent@example.com", passwordHash: "x" } });

    expect(await lib.matchmaking.joinQueue(userId, 2)).toEqual({ status: "queued" });
    expect((await lib.matchmaking.getMatchmakingState(userId)).queued).toEqual({ gameId: 2 });
    expect(await lib.matchmaking.queueCount(2)).toBe(1);

    const paired = await lib.matchmaking.joinQueue(other.id, 2);
    expect(paired.status).toBe("matched");
    if (paired.status === "matched") {
      expect(paired.match.opponent).toBe("Integration Tester");
      expect(paired.match.gameId).toBe(2);
    }

    const state = await lib.matchmaking.getMatchmakingState(userId);
    expect(state.queued).toBeNull();
    expect(state.match?.opponent).toBe("Opponent");
    expect(await lib.matchmaking.queueCount(2)).toBe(0);
  });

  it("does not pair players on different games and lets a player leave", async () => {
    const third = await lib.db.user.create({ data: { name: "Third", email: "third@example.com", passwordHash: "x" } });
    expect((await lib.matchmaking.joinQueue(userId, 4)).status).toBe("queued");
    expect((await lib.matchmaking.joinQueue(third.id, 6)).status).toBe("queued");
    await lib.matchmaking.leaveQueue(userId);
    expect((await lib.matchmaking.getMatchmakingState(userId)).queued).toBeNull();
    expect(await lib.matchmaking.queueCount(4)).toBe(0);
  });
});

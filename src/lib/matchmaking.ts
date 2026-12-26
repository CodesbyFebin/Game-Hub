// Matchmaking queue + server-authoritative pairing (RC4).
// Two waiting players on the same game are paired into a Match row.

import { db } from "./db";

export const QUEUE_TTL_MS = 5 * 60_000;
export const RECENT_MATCH_MS = 10 * 60_000;

export type MatchView = { id: string; gameId: number; opponent: string; createdAt: string };

async function toMatchView(match: { id: string; gameId: number; playerA: string; playerB: string; createdAt: Date }, userId: string): Promise<MatchView> {
  const opponentId = match.playerA === userId ? match.playerB : match.playerA;
  const opponent = await db.user.findUnique({ where: { id: opponentId }, select: { name: true } });
  return { id: match.id, gameId: match.gameId, opponent: opponent?.name ?? "Player", createdAt: match.createdAt.toISOString() };
}

export async function leaveQueue(userId: string): Promise<void> {
  await db.matchQueueEntry.deleteMany({ where: { userId } });
}

export async function joinQueue(
  userId: string,
  gameId: number
): Promise<{ status: "matched"; match: MatchView } | { status: "queued" }> {
  const now = Date.now();
  await db.matchQueueEntry.deleteMany({ where: { createdAt: { lt: new Date(now - QUEUE_TTL_MS) } } });
  await db.matchQueueEntry.deleteMany({ where: { userId } });

  const opponent = await db.matchQueueEntry.findFirst({
    where: { gameId, userId: { not: userId } },
    orderBy: { createdAt: "asc" }
  });

  if (opponent) {
    const match = await db.$transaction(async (tx) => {
      await tx.matchQueueEntry.deleteMany({ where: { userId: { in: [userId, opponent.userId] } } });
      return tx.match.create({ data: { gameId, playerA: opponent.userId, playerB: userId } });
    });
    return { status: "matched", match: await toMatchView(match, userId) };
  }

  await db.matchQueueEntry.create({ data: { userId, gameId } });
  return { status: "queued" };
}

export async function getMatchmakingState(userId: string): Promise<{ queued: { gameId: number } | null; match: MatchView | null }> {
  const entry = await db.matchQueueEntry.findUnique({ where: { userId } });
  if (entry) {
    if (Date.now() - entry.createdAt.getTime() > QUEUE_TTL_MS) {
      await db.matchQueueEntry.deleteMany({ where: { id: entry.id } });
      return { queued: null, match: null };
    }
    return { queued: { gameId: entry.gameId }, match: null };
  }
  const match = await db.match.findFirst({
    where: {
      createdAt: { gte: new Date(Date.now() - RECENT_MATCH_MS) },
      OR: [{ playerA: userId }, { playerB: userId }]
    },
    orderBy: { createdAt: "desc" }
  });
  return { queued: null, match: match ? await toMatchView(match, userId) : null };
}

export async function queueCount(gameId: number): Promise<number> {
  return db.matchQueueEntry.count({ where: { gameId, createdAt: { gte: new Date(Date.now() - QUEUE_TTL_MS) } } });
}

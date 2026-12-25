import { db } from "./db";

export type GameCollection = "wishlist" | "cart";

export async function listGameIds(userId: string, kind: GameCollection): Promise<number[]> {
  const rows =
    kind === "wishlist"
      ? await db.wishlistItem.findMany({ where: { userId }, select: { gameId: true }, orderBy: { createdAt: "asc" } })
      : await db.cartItem.findMany({ where: { userId }, select: { gameId: true }, orderBy: { createdAt: "asc" } });
  return rows.map((r) => r.gameId);
}

/** Toggle a game in a user's wishlist or cart and return the fresh id list. */
export async function toggleGame(userId: string, kind: GameCollection, gameId: number): Promise<number[]> {
  if (kind === "wishlist") {
    const existing = await db.wishlistItem.findUnique({ where: { userId_gameId: { userId, gameId } } });
    if (existing) await db.wishlistItem.delete({ where: { id: existing.id } });
    else await db.wishlistItem.create({ data: { userId, gameId } });
  } else {
    const existing = await db.cartItem.findUnique({ where: { userId_gameId: { userId, gameId } } });
    if (existing) await db.cartItem.delete({ where: { id: existing.id } });
    else await db.cartItem.create({ data: { userId, gameId } });
  }
  return listGameIds(userId, kind);
}

export async function listEventIds(userId: string): Promise<string[]> {
  const rows = await db.eventRsvp.findMany({ where: { userId }, select: { eventId: true }, orderBy: { createdAt: "asc" } });
  return rows.map((r) => r.eventId);
}

export async function toggleRsvp(userId: string, eventId: string): Promise<string[]> {
  const existing = await db.eventRsvp.findUnique({ where: { userId_eventId: { userId, eventId } } });
  if (existing) await db.eventRsvp.delete({ where: { id: existing.id } });
  else await db.eventRsvp.create({ data: { userId, eventId } });
  return listEventIds(userId);
}

export const MESSAGE_PAGE_SIZE = 50;

export async function listMessages(channel: string) {
  const rows = await db.chatMessage.findMany({
    where: { channel },
    orderBy: { createdAt: "desc" },
    take: MESSAGE_PAGE_SIZE,
    include: { user: { select: { name: true } } }
  });
  return rows
    .reverse()
    .map((m) => ({ id: m.id, channel: m.channel, user: m.user.name, text: m.body, createdAt: m.createdAt.toISOString() }));
}

export async function createMessage(userId: string, channel: string, body: string) {
  const row = await db.chatMessage.create({ data: { userId, channel, body }, include: { user: { select: { name: true } } } });
  return { id: row.id, channel: row.channel, user: row.user.name, text: row.body, createdAt: row.createdAt.toISOString() };
}

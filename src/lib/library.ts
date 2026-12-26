// A user's own library: titles they have added (RC2). Provider imports are a
// separate adapter layer (see src/lib/providers.ts) and are not configured yet.

import { db } from "./db";

export async function listLibrary(userId: string): Promise<number[]> {
  const rows = await db.libraryItem.findMany({ where: { userId }, select: { gameId: true }, orderBy: { createdAt: "asc" } });
  return rows.map((r) => r.gameId);
}

export async function toggleLibraryItem(userId: string, gameId: number, source = "catalog"): Promise<number[]> {
  const existing = await db.libraryItem.findUnique({ where: { userId_gameId_source: { userId, gameId, source } } });
  if (existing) await db.libraryItem.delete({ where: { id: existing.id } });
  else await db.libraryItem.create({ data: { userId, gameId, source } });
  return listLibrary(userId);
}

export async function clearLibrary(userId: string): Promise<void> {
  await db.libraryItem.deleteMany({ where: { userId } });
}

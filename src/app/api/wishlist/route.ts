import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { assertSameOrigin, errorResponse, HttpError, readJsonBody } from "@/lib/http";
import { consumeRateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { RATE_LIMITS } from "@/lib/env";
import { gameIdSchema } from "@/lib/validation";
import { getGame } from "@/lib/catalog";
import { listGameIds, toggleGame } from "@/lib/user-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireUser();
    return NextResponse.json({ gameIds: await listGameIds(user.id, "wishlist") }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const user = await requireUser();
    const limit = await consumeRateLimit(`writes:user:${user.id}`, RATE_LIMITS.writesPerUser.limit, RATE_LIMITS.writesPerUser.windowMs);
    if (!limit.allowed) {
      return NextResponse.json({ error: "Too many requests. Slow down a little.", code: "rate_limited" }, { status: 429, headers: rateLimitHeaders(limit) });
    }
    const parsed = gameIdSchema.safeParse(await readJsonBody(req, 1_024));
    if (!parsed.success) throw new HttpError(400, "invalid_input", "gameId must be a positive integer.");
    if (!getGame(parsed.data.gameId)) throw new HttpError(404, "game_not_found", "That game is not in the catalog.");
    const gameIds = await toggleGame(user.id, "wishlist", parsed.data.gameId);
    return NextResponse.json({ gameIds }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}

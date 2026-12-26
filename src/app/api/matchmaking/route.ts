import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { assertSameOrigin, errorResponse, HttpError, readJsonBody } from "@/lib/http";
import { consumeRateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { RATE_LIMITS } from "@/lib/env";
import { matchmakingSchema } from "@/lib/validation";
import { getGame } from "@/lib/catalog";
import { getMatchmakingState, joinQueue, leaveQueue, queueCount } from "@/lib/matchmaking";
import { POINTS, awardAchievement } from "@/lib/rewards";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireUser();
    const state = await getMatchmakingState(user.id);
    const gameId = state.queued?.gameId ?? state.match?.gameId ?? null;
    return NextResponse.json(
      { ...state, waiting: gameId === null ? 0 : await queueCount(gameId) },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const user = await requireUser();
    const limit = await consumeRateLimit(
      `matchmaking:user:${user.id}`,
      RATE_LIMITS.matchmakingPerUser.limit,
      RATE_LIMITS.matchmakingPerUser.windowMs
    );
    if (!limit.allowed) {
      return NextResponse.json({ error: "Too many matchmaking requests. Wait a moment.", code: "rate_limited" }, { status: 429, headers: rateLimitHeaders(limit) });
    }

    const parsed = matchmakingSchema.safeParse(await readJsonBody(req, 1_024));
    if (!parsed.success) throw new HttpError(400, "invalid_input", "Send { gameId, action: 'join' | 'leave' }.");
    if (parsed.data.action === "leave") {
      await leaveQueue(user.id);
      return NextResponse.json({ status: "left" }, { headers: { "Cache-Control": "no-store" } });
    }

    const game = getGame(parsed.data.gameId);
    if (!game) throw new HttpError(404, "game_not_found", "That game is not in the catalog.");

    const result = await joinQueue(user.id, game.id);
    if (result.status === "matched") {
      await awardAchievement(user.id, {
        achievement: "first-match",
        points: POINTS.firstMatch,
        idempotencyKey: `first-match:${user.id}`,
        refId: result.match.id
      });
      return NextResponse.json({ status: "matched", match: result.match, game: { id: game.id, title: game.title } }, { headers: { "Cache-Control": "no-store" } });
    }
    return NextResponse.json({ status: "queued", game: { id: game.id, title: game.title }, waiting: await queueCount(game.id) }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}

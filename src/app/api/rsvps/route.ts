import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { assertSameOrigin, errorResponse, HttpError, readJsonBody } from "@/lib/http";
import { consumeRateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { RATE_LIMITS } from "@/lib/env";
import { rsvpSchema } from "@/lib/validation";
import { EVENT_DEFS } from "@/lib/catalog";
import { listEventIds, toggleRsvp } from "@/lib/user-data";
import { POINTS, safeAward } from "@/lib/rewards";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireUser();
    return NextResponse.json({ eventIds: await listEventIds(user.id) }, { headers: { "Cache-Control": "no-store" } });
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
    const parsed = rsvpSchema.safeParse(await readJsonBody(req, 1_024));
    if (!parsed.success) throw new HttpError(400, "invalid_input", "eventId is required.");
    if (!EVENT_DEFS.some((e) => e.id === parsed.data.eventId)) {
      throw new HttpError(404, "event_not_found", "That event is not in the schedule.");
    }
    const eventIds = await toggleRsvp(user.id, parsed.data.eventId);
    if (eventIds.includes(parsed.data.eventId)) {
      await safeAward(user.id, {
        achievement: "event-rsvp",
        points: POINTS.rsvp,
        idempotencyKey: `rsvp:${user.id}:${parsed.data.eventId}`,
        refId: parsed.data.eventId
      });
    }
    return NextResponse.json({ eventIds }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}

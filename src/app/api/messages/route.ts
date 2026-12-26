import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { assertSameOrigin, errorResponse, HttpError, readJsonBody } from "@/lib/http";
import { consumeRateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { RATE_LIMITS } from "@/lib/env";
import { messageSchema } from "@/lib/validation";
import { createMessage, listMessages } from "@/lib/user-data";
import { screenMessage } from "@/lib/moderation";
import { POINTS, safeAward } from "@/lib/rewards";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await requireUser();
    const channel = req.nextUrl.searchParams.get("channel") ?? "general";
    if (!messageSchema.shape.channel.safeParse(channel).success) {
      throw new HttpError(400, "invalid_channel", "Unknown channel.");
    }
    return NextResponse.json({ messages: await listMessages(channel) }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const user = await requireUser();
    const limit = await consumeRateLimit(
      `messages:user:${user.id}`,
      RATE_LIMITS.messagesPerUser.limit,
      RATE_LIMITS.messagesPerUser.windowMs
    );
    if (!limit.allowed) {
      return NextResponse.json({ error: "You are sending messages too quickly.", code: "rate_limited" }, { status: 429, headers: rateLimitHeaders(limit) });
    }
    const parsed = messageSchema.safeParse(await readJsonBody(req, 2_048));
    if (!parsed.success) {
      throw new HttpError(400, "invalid_input", parsed.error.issues[0]?.message ?? "Message is invalid.");
    }
    const screened = screenMessage(parsed.data.body);
    if (!screened.ok) throw new HttpError(400, "message_blocked", screened.reason);
    const message = await createMessage(user.id, parsed.data.channel, screened.text);
    await safeAward(user.id, {
      achievement: "first-message",
      points: POINTS.firstMessage,
      idempotencyKey: `first-message:${user.id}`,
      refId: message.id
    });
    return NextResponse.json({ message }, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { registerSchema } from "@/lib/validation";
import { assertSameOrigin, clientIp, errorResponse, HttpError, readJsonBody } from "@/lib/http";
import { attachSessionCookie, createSession } from "@/lib/auth";
import { consumeRateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { RATE_LIMITS } from "@/lib/env";
import { logAudit } from "@/lib/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 4_096;

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const ip = clientIp(req);

    const limit = await consumeRateLimit(`register:ip:${ip}`, RATE_LIMITS.registerPerIp.limit, RATE_LIMITS.registerPerIp.windowMs);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Too many sign-up attempts. Try again later.", code: "rate_limited" },
        { status: 429, headers: rateLimitHeaders(limit) }
      );
    }

    const body = await readJsonBody(req, MAX_BODY_BYTES);
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(400, "invalid_input", parsed.error.issues[0]?.message ?? "Check your details.");
    }
    const { name, email, password } = parsed.data;

    const existing = await db.user.findUnique({ where: { email } });
    if (existing) throw new HttpError(409, "email_taken", "An account with this email already exists.");

    const passwordHash = await hashPassword(password);
    let user;
    try {
      user = await db.user.create({ data: { name, email, passwordHash } });
    } catch (err) {
      // Unique constraint race between two simultaneous sign-ups.
      if (typeof err === "object" && err && "code" in err && (err as { code?: string }).code === "P2002") {
        throw new HttpError(409, "email_taken", "An account with this email already exists.");
      }
      throw err;
    }

    const session = await createSession(user.id, { ip, userAgent: req.headers.get("user-agent") ?? undefined });
    await logAudit("auth.register", { userId: user.id, ip });

    const res = NextResponse.json(
      { user: { id: user.id, name: user.name, email: user.email, role: user.role } },
      { status: 201 }
    );
    return attachSessionCookie(res, session.token, session.expiresAt);
  } catch (err) {
    return errorResponse(err);
  }
}

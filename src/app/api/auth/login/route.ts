import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/password";
import { loginSchema } from "@/lib/validation";
import { assertSameOrigin, clientIp, errorResponse, HttpError, readJsonBody } from "@/lib/http";
import { attachSessionCookie, createSession } from "@/lib/auth";
import { consumeRateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { RATE_LIMITS } from "@/lib/env";
import { logAudit } from "@/lib/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 4_096;

// Hash compared against when the email is unknown, so a missing account costs
// roughly the same time as a wrong password.
let dummyHash: Promise<string> | null = null;
function getDummyHash() {
  dummyHash ??= hashPassword("gamehub-dummy-password-1");
  return dummyHash;
}

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const ip = clientIp(req);

    const limit = await consumeRateLimit(`login:ip:${ip}`, RATE_LIMITS.loginPerIp.limit, RATE_LIMITS.loginPerIp.windowMs);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Too many sign-in attempts. Try again later.", code: "rate_limited" },
        { status: 429, headers: rateLimitHeaders(limit) }
      );
    }

    const body = await readJsonBody(req, MAX_BODY_BYTES);
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) throw new HttpError(400, "invalid_input", "Enter your email and password.");
    const { email, password } = parsed.data;

    const user = await db.user.findUnique({ where: { email } });
    if (!user) {
      await verifyPassword(password, await getDummyHash());
      await logAudit("auth.login_failed", { ip, detail: "unknown account" });
      throw new HttpError(401, "invalid_credentials", "Invalid email or password.");
    }

    const ok = await verifyPassword(password, user.passwordHash);
    if (!ok) {
      await logAudit("auth.login_failed", { userId: user.id, ip });
      throw new HttpError(401, "invalid_credentials", "Invalid email or password.");
    }

    const session = await createSession(user.id, { ip, userAgent: req.headers.get("user-agent") ?? undefined });
    await logAudit("auth.login", { userId: user.id, ip });

    const res = NextResponse.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role } });
    return attachSessionCookie(res, session.token, session.expiresAt);
  } catch (err) {
    return errorResponse(err);
  }
}

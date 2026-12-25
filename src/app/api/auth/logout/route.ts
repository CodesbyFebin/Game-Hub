import { NextRequest, NextResponse } from "next/server";
import { assertSameOrigin, clientIp, errorResponse } from "@/lib/http";
import { clearSessionCookie, destroySession } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    await destroySession();
    await logAudit("auth.logout", { ip: clientIp(req) });
    return clearSessionCookie(NextResponse.json({ ok: true }));
  } catch (err) {
    return errorResponse(err);
  }
}

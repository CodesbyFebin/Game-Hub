import { NextRequest, NextResponse } from "next/server";
import { clearSessionCookie, requireUser } from "@/lib/auth";
import { assertSameOrigin, clientIp, errorResponse, HttpError, readJsonBody } from "@/lib/http";
import { db } from "@/lib/db";
import { deleteAccountSchema } from "@/lib/validation";
import { logAudit } from "@/lib/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Data export (RC3 privacy control): everything the account owns, as JSON. */
export async function GET() {
  try {
    const user = await requireUser();
    const [account, wishlist, cart, rsvps, library, messages, points, receipts, aiUsage] = await Promise.all([
      db.user.findUnique({ where: { id: user.id }, select: { id: true, name: true, email: true, createdAt: true } }),
      db.wishlistItem.findMany({ where: { userId: user.id }, select: { gameId: true, createdAt: true } }),
      db.cartItem.findMany({ where: { userId: user.id }, select: { gameId: true, createdAt: true } }),
      db.eventRsvp.findMany({ where: { userId: user.id }, select: { eventId: true, createdAt: true } }),
      db.libraryItem.findMany({ where: { userId: user.id }, select: { gameId: true, source: true, createdAt: true } }),
      db.chatMessage.findMany({ where: { userId: user.id }, select: { channel: true, body: true, createdAt: true }, orderBy: { createdAt: "asc" } }),
      db.pointsEntry.findMany({ where: { userId: user.id }, select: { delta: true, reason: true, createdAt: true } }),
      db.achievementReceipt.findMany({ where: { userId: user.id }, select: { id: true, achievement: true, points: true, issuedAt: true, signature: true } }),
      db.aiDailyUsage.findMany({ where: { userId: user.id }, select: { day: true, requests: true, totalTokens: true } })
    ]);

    const payload = {
      exportedAt: new Date().toISOString(),
      account,
      wishlist,
      cart,
      rsvps,
      library,
      messages,
      points,
      receipts,
      aiUsage
    };
    return new NextResponse(JSON.stringify(payload, null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": 'attachment; filename="gamehub-account-export.json"',
        "Cache-Control": "no-store"
      }
    });
  } catch (err) {
    return errorResponse(err);
  }
}

/** Account deletion: removes the user and every row that cascades from it. */
export async function DELETE(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const user = await requireUser();
    const parsed = deleteAccountSchema.safeParse(await readJsonBody(req, 1_024));
    if (!parsed.success) {
      throw new HttpError(400, "confirmation_required", 'Send {"confirm":"DELETE"} to delete your account.');
    }
    await db.user.delete({ where: { id: user.id } });
    await logAudit("account.deleted", { userId: user.id, ip: clientIp(req) });
    return clearSessionCookie(NextResponse.json({ ok: true }));
  } catch (err) {
    return errorResponse(err);
  }
}

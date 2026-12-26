import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { errorResponse, HttpError } from "@/lib/http";
import { db } from "@/lib/db";
import { messageSchema } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const POLL_MS = 1_500;
const STREAM_LIFETIME_MS = 55_000; // the browser reconnects automatically

/**
 * Server-sent events for one chat channel. New messages are polled from the
 * database and pushed as `message` events, so the same stream works across
 * several server instances. Requires a signed-in session.
 */
export async function GET(req: NextRequest) {
  try {
    await requireUser();
    const channel = req.nextUrl.searchParams.get("channel") ?? "general";
    if (!messageSchema.shape.channel.safeParse(channel).success) {
      throw new HttpError(400, "invalid_channel", "Unknown channel.");
    }

    const latest = await db.chatMessage.findFirst({ where: { channel }, orderBy: { createdAt: "desc" }, select: { createdAt: true } });
    let lastSeen = latest?.createdAt ?? new Date();
    const encoder = new TextEncoder();

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        let closed = false;
        const close = () => {
          if (closed) return;
          closed = true;
          try { controller.close(); } catch { /* already closed */ }
        };
        const send = (event: string, data: unknown) => {
          if (closed) return;
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        };

        req.signal.addEventListener("abort", close);
        send("ready", { channel });
        const startedAt = Date.now();

        try {
          while (!closed && Date.now() - startedAt < STREAM_LIFETIME_MS) {
            await new Promise((resolve) => setTimeout(resolve, POLL_MS));
            if (closed) break;
            const rows = await db.chatMessage.findMany({
              where: { channel, createdAt: { gt: lastSeen } },
              orderBy: { createdAt: "asc" },
              take: 50,
              include: { user: { select: { name: true } } }
            });
            for (const row of rows) {
              lastSeen = row.createdAt;
              send("message", {
                id: row.id,
                channel: row.channel,
                user: row.user.name,
                text: row.body,
                createdAt: row.createdAt.toISOString()
              });
            }
          }
        } catch (err) {
          console.error("Chat stream ended early:", err instanceof Error ? err.message : err);
        } finally {
          close();
        }
      }
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-store, no-transform",
        "Connection": "keep-alive",
        "X-Accel-Buffering": "no"
      }
    });
  } catch (err) {
    return errorResponse(err);
  }
}

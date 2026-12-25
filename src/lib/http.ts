import { NextResponse } from "next/server";

export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public headers?: Record<string, string>
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export function jsonError(status: number, code: string, message: string, headers?: Record<string, string>) {
  return NextResponse.json({ error: message, code }, { status, headers });
}

export function errorResponse(err: unknown): NextResponse {
  if (err instanceof HttpError) {
    return NextResponse.json({ error: err.message, code: err.code }, { status: err.status, headers: err.headers });
  }
  console.error("Unhandled API error:", err instanceof Error ? err.message : err);
  return NextResponse.json({ error: "Something went wrong.", code: "internal_error" }, { status: 500 });
}

/**
 * Read a JSON body with a hard byte cap. Checks Content-Length first, then
 * streams and cancels as soon as the cap is crossed, so an oversized body is
 * never buffered in full.
 */
export async function readJsonBody(req: Request, maxBytes: number): Promise<unknown> {
  const declared = Number(req.headers.get("content-length") ?? "");
  if (Number.isFinite(declared) && declared > maxBytes) {
    throw new HttpError(413, "payload_too_large", `Request body must be at most ${maxBytes} bytes.`);
  }
  if (!req.body) throw new HttpError(400, "invalid_json", "Request body is required.");

  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      received += value.byteLength;
      if (received > maxBytes) {
        await reader.cancel();
        throw new HttpError(413, "payload_too_large", `Request body must be at most ${maxBytes} bytes.`);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock?.();
  }

  const text = Buffer.concat(chunks).toString("utf8");
  if (!text.trim()) throw new HttpError(400, "invalid_json", "Request body is required.");
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, "invalid_json", "Request body must be valid JSON.");
  }
}

/** First hop of X-Forwarded-For, or "unknown". Only trust this behind a proxy you control. */
export function clientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  return req.headers.get("x-real-ip")?.trim().slice(0, 64) || "unknown";
}

/**
 * Cookie-authenticated writes must come from our own origin. Browsers always
 * send Origin on cross-site POST/PUT/DELETE, so a mismatch is a CSRF attempt.
 */
export function assertSameOrigin(req: Request): void {
  const origin = req.headers.get("origin");
  if (!origin) return; // non-browser client (no ambient cookie risk)
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new HttpError(403, "bad_origin", "Request origin is not allowed.");
  }
  const host = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim() || req.headers.get("host");
  if (host && originHost !== host) {
    throw new HttpError(403, "bad_origin", "Request origin is not allowed.");
  }
}

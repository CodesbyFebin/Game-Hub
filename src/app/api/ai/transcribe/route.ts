import { NextRequest, NextResponse } from "next/server";
import { SarvamAIClient } from "sarvamai";
import { requireUser } from "@/lib/auth";
import { assertSameOrigin, errorResponse, HttpError, jsonError, readJsonBody } from "@/lib/http";
import { consumeRateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { AI_LIMITS, RATE_LIMITS, getSarvamConfig } from "@/lib/env";
import { transcribeSchema } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Voice input for GameHub AI (RC3): transcribe a short audio clip with Sarvam
 * speech-to-text (saaras:v4). Requires a session, is rate limited, and the
 * audio is never stored.
 */
export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const user = await requireUser();

    const limit = await consumeRateLimit(
      `transcribe:user:${user.id}`,
      RATE_LIMITS.transcribePerUser.limit,
      RATE_LIMITS.transcribePerUser.windowMs
    );
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Too many voice requests. Wait a moment and try again.", code: "rate_limited" },
        { status: 429, headers: rateLimitHeaders(limit) }
      );
    }

    const raw = await readJsonBody(req, AI_LIMITS.maxAudioBytes + 4_096);
    const parsed = transcribeSchema.safeParse(raw);
    if (!parsed.success) {
      throw new HttpError(400, "invalid_input", parsed.error.issues[0]?.message ?? "Invalid audio request.");
    }

    const config = getSarvamConfig();
    if (!config.apiKey) return jsonError(503, "ai_not_configured", "Sarvam is not configured on the server.");

    const base64 = parsed.data.audioBase64.replace(/^data:[^;]+;base64,/, "");
    const buffer = Buffer.from(base64, "base64");
    if (buffer.length === 0) throw new HttpError(400, "invalid_input", "Audio clip is empty.");
    if (buffer.length > AI_LIMITS.maxAudioBytes) {
      throw new HttpError(413, "payload_too_large", `Audio clip must be at most ${AI_LIMITS.maxAudioBytes} bytes.`);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), AI_LIMITS.transcribeTimeoutMs);
    try {
      const client = new SarvamAIClient({ apiSubscriptionKey: config.apiKey });
      const result = await client.speechToText.transcribe(
        {
          file: { data: buffer, filename: "voice-clip.webm", contentType: parsed.data.mimeType },
          model: "saaras:v4",
          mode: "transcribe",
          language_code: parsed.data.language ?? "unknown"
        },
        {
          timeoutInSeconds: Math.ceil(AI_LIMITS.transcribeTimeoutMs / 1000),
          maxRetries: 0,
          abortSignal: controller.signal
        }
      );
      const transcript = result.transcript?.trim() ?? "";
      if (!transcript) return jsonError(502, "empty_transcript", "No speech was recognised in that clip.");
      return NextResponse.json({ transcript, languageCode: result.language_code ?? null }, { headers: { "Cache-Control": "no-store" } });
    } catch (err) {
      if (controller.signal.aborted) {
        return jsonError(504, "ai_timeout", "Transcription took too long. Try a shorter clip.");
      }
      console.error("Sarvam speech-to-text failed:", err instanceof Error ? err.message : err);
      return jsonError(502, "ai_upstream_error", "Unable to reach the speech service.");
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    return errorResponse(err);
  }
}

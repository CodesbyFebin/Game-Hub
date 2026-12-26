import { NextRequest, NextResponse } from "next/server";
import { SarvamAIClient } from "sarvamai";
import { requireUser } from "@/lib/auth";
import { assertSameOrigin, errorResponse, HttpError, jsonError, readJsonBody } from "@/lib/http";
import { consumeRateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { AI_LIMITS, RATE_LIMITS, getSarvamConfig } from "@/lib/env";
import { chatSchema } from "@/lib/validation";
import { checkBudget, recordAiUsage } from "@/lib/ai-budget";
import { GAMES } from "@/lib/catalog";
import { languageName, type AiLanguage } from "@/lib/ai-options";
import { POINTS, safeAward } from "@/lib/rewards";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SYSTEM_PROMPT =
  "You are GameHub AI, a helpful, concise gaming assistant. Never imply fictional platform games, rewards, or connections are verified.";

/** Ground the assistant in the real (demo) catalog so it does not invent titles or specs. */
function catalogContext(): string {
  const lines = GAMES.map(
    (g) => `${g.title} (${g.category}, ${g.source}, ${g.free ? "free-to-play" : "paid"}, demo minimum ${g.minRamGb} GB RAM, about ${g.sizeGb} GB storage)`
  ).join("; ");
  return `GameHub demo catalog — 8 sample titles, not verified store listings: ${lines}.`;
}

function buildSystemPrompt(language: AiLanguage, hardware?: { ramGb: number; gpuTier: string }): string {
  const parts = [SYSTEM_PROMPT, catalogContext()];
  if (hardware) {
    parts.push(`The player's device: ${hardware.ramGb} GB RAM, ${hardware.gpuTier} GPU tier. Use this for compatibility advice and say the estimate is illustrative.`);
  }
  parts.push(`Reply in ${languageName(language)}.`);
  return parts.join(" ");
}

type ChatResult = {
  choices?: { message?: { content?: string } }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
};

export async function POST(req: NextRequest) {
  const startedAt = Date.now();
  let userId: string | null = null;
  let model = "";

  try {
    assertSameOrigin(req);

    // 1. Authentication — the endpoint is not public.
    const user = await requireUser();
    userId = user.id;

    // 2. Per-user durable rate limit.
    const limit = await consumeRateLimit(`ai:user:${user.id}`, RATE_LIMITS.aiPerUser.limit, RATE_LIMITS.aiPerUser.windowMs);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "You are sending AI requests too quickly. Wait a moment and try again.", code: "rate_limited" },
        { status: 429, headers: rateLimitHeaders(limit) }
      );
    }

    // 3. Bounded request parsing.
    const raw = await readJsonBody(req, AI_LIMITS.maxBodyBytes);
    const parsed = chatSchema.safeParse(raw);
    if (!parsed.success) {
      throw new HttpError(400, "invalid_input", parsed.error.issues[0]?.message ?? "Invalid chat request.");
    }
    const messages = parsed.data.messages;
    const systemPrompt = buildSystemPrompt(parsed.data.language ?? "en-IN", parsed.data.hardware);

    // 4. Provider configuration.
    const config = getSarvamConfig();
    model = config.model;
    if (!config.apiKey) {
      return jsonError(503, "ai_not_configured", "Sarvam is not configured on the server.");
    }

    // 5. Daily token / request budget (per user and global).
    const { snapshot, verdict } = await checkBudget(user.id);
    if (!verdict.allowed) {
      return NextResponse.json(
        { error: verdict.message, code: "budget_exhausted", reason: verdict.reason },
        { status: 429, headers: { "Cache-Control": "no-store" } }
      );
    }

    // 6. Provider call with a hard timeout and no retries (retries amplify spend).
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), AI_LIMITS.timeoutMs);
    let data: ChatResult;
    try {
      const client = new SarvamAIClient({ apiSubscriptionKey: config.apiKey });
      const response = await client.chat.completions(
        {
          model: config.model,
          messages: [{ role: "system", content: systemPrompt }, ...messages],
          max_tokens: AI_LIMITS.maxOutputTokens
        },
        {
          timeoutInSeconds: Math.ceil(AI_LIMITS.timeoutMs / 1000),
          maxRetries: 0,
          abortSignal: controller.signal
        }
      );
      data = response as unknown as ChatResult;
    } catch (err) {
      const timedOut = controller.signal.aborted;
      await recordAiUsage({
        userId: user.id,
        model: config.model,
        status: timedOut ? "timeout" : "error",
        promptText: JSON.stringify(messages),
        latencyMs: Date.now() - startedAt
      });
      if (timedOut) {
        return jsonError(504, "ai_timeout", "The AI took too long to respond. Try a shorter question.");
      }
      console.error("Sarvam API request failed:", err instanceof Error ? err.message : err);
      return jsonError(502, "ai_upstream_error", "Unable to reach the AI service.");
    } finally {
      clearTimeout(timer);
    }

    const reply = data?.choices?.[0]?.message?.content?.trim();
    const usage = data?.usage;

    // 7. Record actual usage in the ledger (before replying, even if the reply is empty).
    const { totalTokens } = await recordAiUsage({
      userId: user.id,
      model: config.model,
      status: reply ? "ok" : "error",
      promptTokens: usage?.prompt_tokens,
      completionTokens: usage?.completion_tokens,
      promptText: JSON.stringify(messages),
      replyText: reply ?? "",
      latencyMs: Date.now() - startedAt
    });

    if (!reply) return jsonError(502, "ai_empty_response", "The AI returned no response.");

    await safeAward(user.id, {
      achievement: "first-ai-request",
      points: POINTS.firstAiRequest,
      idempotencyKey: `first-ai:${user.id}`
    });

    return NextResponse.json(
      {
        reply,
        model: config.model,
        usage: { totalTokens },
        quota: {
          day: snapshot.day,
          requestsUsed: snapshot.userRequests + 1,
          requestsPerDay: AI_LIMITS.dailyRequestsPerUser,
          tokensRemaining: Math.max(0, AI_LIMITS.dailyTokensPerUser - snapshot.userTokens - totalTokens)
        }
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    // A failed request still consumed a provider call when it got that far.
    if (userId && model && !(err instanceof HttpError)) {
      await recordAiUsage({ userId, model, status: "error", latencyMs: Date.now() - startedAt }).catch(() => undefined);
    }
    return errorResponse(err);
  }
}

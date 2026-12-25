import { db } from "./db";

/** Best-effort audit trail for security-relevant actions. Never throws. */
export async function logAudit(action: string, opts: { userId?: string | null; ip?: string; detail?: string } = {}): Promise<void> {
  try {
    await db.auditLog.create({
      data: {
        action,
        userId: opts.userId ?? null,
        ip: opts.ip?.slice(0, 64) ?? null,
        detail: opts.detail?.slice(0, 500) ?? null
      }
    });
  } catch (err) {
    console.error("Audit log write failed:", err instanceof Error ? err.message : err);
  }
}

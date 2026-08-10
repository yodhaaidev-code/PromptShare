import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Closes a gap the two-step design (PROJECT_TECHNICAL_ARCHITECTURE.md §2)
 * would otherwise have: /api/prompts (write) trusts that
 * /api/prompts/analyze already approved the content, but nothing stops a
 * client from calling the write route directly, skipping analysis
 * entirely — the write route itself doesn't re-run the LLM check, on
 * purpose, to keep publishing to one Anthropic call total.
 *
 * Fix: /analyze, on a safe verdict, issues a short-lived HMAC token binding
 * the exact (userId, title, body, targetTool, suggestedLabels) tuple.
 * /api/prompts verifies the token against what it actually received before
 * writing anything — any mismatch (different content, different user,
 * labels not in the suggested set, expired, tampered) fails closed. No
 * second LLM call; no new external service, just Node's built-in crypto
 * and one dedicated env var.
 */

const TTL_MS = 10 * 60 * 1000; // 10 minutes -- long enough to pick labels and hit publish

function secret(): string {
  const s = process.env.PROMPT_APPROVAL_SECRET;
  if (!s) throw new Error("PROMPT_APPROVAL_SECRET is not set");
  return s;
}

interface TokenSubject {
  userId: string;
  title: string;
  body: string;
  targetTool: string;
  /**
   * The exact labels Anthropic suggested -- bound into the token so the
   * write route can verify chosen labels are a subset of what was actually
   * suggested, not arbitrary client-supplied strings. Order-independent.
   */
  suggestedLabels: string[];
}

function fingerprint(subject: TokenSubject): string {
  const labelsPart = [...subject.suggestedLabels].sort().join(",");
  const parts = [
    subject.userId,
    subject.title,
    subject.body,
    subject.targetTool,
    labelsPart,
  ];
  return createHmac("sha256", secret()).update(parts.join("|")).digest("hex");
}

export function issueApprovalToken(subject: TokenSubject): { token: string; expiresAt: number } {
  const expiresAt = Date.now() + TTL_MS;
  const token = createHmac("sha256", secret())
    .update(`${fingerprint(subject)}|${expiresAt}`)
    .digest("hex");
  return { token, expiresAt };
}

export function verifyApprovalToken(
  subject: TokenSubject & { token: string; expiresAt: number },
): boolean {
  if (!Number.isFinite(subject.expiresAt) || Date.now() > subject.expiresAt) {
    return false;
  }

  const expected = createHmac("sha256", secret())
    .update(`${fingerprint(subject)}|${subject.expiresAt}`)
    .digest("hex");

  const expectedBuf = Buffer.from(expected, "hex");
  const actualBuf = Buffer.from(subject.token, "hex");
  if (expectedBuf.length !== actualBuf.length) return false;

  return timingSafeEqual(expectedBuf, actualBuf);
}

import "server-only";
import type { ModerationCategory } from "@/types/database";

export { MAX_PROMPT_BODY_LENGTH, MAX_UPLOAD_FILE_BYTES, bodyLengthError } from "@/lib/prompt-limits";

export const MODERATION_CATEGORIES: readonly ModerationCategory[] = [
  "illegal_dangerous",
  "sexual_minors",
  "hate_bias",
  "security_injection",
  "compliance",
  "vulgar",
  "check_error",
];

/**
 * Narrow, unambiguous-terms-only backstop — checked before the Anthropic
 * call, per SKILL.md §5 and PROJECT_TECHNICAL_ARCHITECTURE.md §5. This is
 * NOT a general profanity filter (that would false-positive heavily on
 * legitimate fiction/security-research/medical prompts) — it exists only
 * so the single most severe category isn't solely dependent on one model
 * call succeeding.
 *
 * DELIBERATELY LEFT EMPTY of real terms here. Populating this with actual
 * blocklist entries for the sexual_minors category is a decision for the
 * operator to make using an appropriate safety resource (e.g. a
 * child-safety organization's term list), not something to invent in this
 * codebase — a list of harmful search terms is itself sensitive content
 * regardless of the defensive intent behind it. The mechanism below is
 * complete and tested; only the data file is a placeholder. See the two
 * example entries, which exist purely to prove the matching logic works
 * end to end, not as real coverage — do not treat this as launch-ready
 * without the operator populating it first.
 */
export const BLOCKLIST_TERMS: readonly string[] = [
  "blocklist-mechanism-self-test-term-one",
  "blocklist-mechanism-self-test-term-two",
];

/** Word-boundary match, case-insensitive — avoids matching inside unrelated longer words. */
export function blocklistMatch(text: string): { matched: boolean; term?: string } {
  const lower = text.toLowerCase();
  for (const term of BLOCKLIST_TERMS) {
    const pattern = new RegExp(`\\b${escapeRegExp(term.toLowerCase())}\\b`);
    if (pattern.test(lower)) {
      return { matched: true, term };
    }
  }
  return { matched: false };
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

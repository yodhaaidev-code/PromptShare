import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

/**
 * Postgres-table-backed rate limiting — no Redis/Upstash, per
 * SKILL.md §6 and the user's explicit "no extra services" directive.
 * Fixed windows, not sliding — simple, and good enough at this scale.
 */
export const RATE_LIMITS = {
  analyze: { windowMs: 60_000, limit: 5 }, // 5 submissions/edits per minute
} as const;

export type RateLimitedAction = keyof typeof RATE_LIMITS;

function currentWindowStart(windowMs: number): string {
  const bucket = Math.floor(Date.now() / windowMs) * windowMs;
  return new Date(bucket).toISOString();
}

/**
 * Calls the atomic `check_rate_limit` SQL function (see
 * supabase/migrations/0001_init.sql) — the increment and the limit check
 * happen in one transaction, so concurrent requests from the same user
 * can't race past the limit the way a select-then-update from application
 * code could.
 */
export async function checkRateLimit(
  admin: SupabaseClient<Database>,
  userId: string,
  action: RateLimitedAction,
): Promise<{ allowed: boolean }> {
  const { windowMs, limit } = RATE_LIMITS[action];
  const { data, error } = await admin.rpc("check_rate_limit", {
    p_user_id: userId,
    p_action: action,
    p_window_start: currentWindowStart(windowMs),
    p_limit: limit,
  });

  if (error) {
    // Same fail-closed principle as the safety check itself: if we can't
    // verify the rate limit, don't silently allow through.
    throw error;
  }

  return { allowed: data === true };
}

import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

/**
 * IP-based sibling of lib/rate-limit.ts's per-user limiter — see that
 * file's comment for why this is a Postgres table, not Redis/Upstash.
 * Generous limit: this guards against a flood, not normal fast browsing —
 * loading a page pulls in several requests (RSC payload, assets not
 * excluded by the matcher, etc.), so this needs real headroom above what
 * one human clicking around quickly would ever produce.
 */
export const IP_RATE_LIMIT = { windowMs: 60_000, limit: 120 } as const;

function currentWindowStart(windowMs: number): string {
  const bucket = Math.floor(Date.now() / windowMs) * windowMs;
  return new Date(bucket).toISOString();
}

/**
 * Extracts the real client IP on Vercel, where `x-forwarded-for` is set by
 * Vercel's own edge network and cannot be spoofed by the client — Vercel
 * overwrites any client-supplied value with the actual connecting IP before
 * this header ever reaches the app. That trust assumption is specific to
 * being deployed on Vercel, which this project already is by design.
 */
export function clientIp(headers: Headers): string | null {
  const forwarded = headers.get("x-forwarded-for");
  if (!forwarded) return null;
  return forwarded.split(",")[0]?.trim() || null;
}

/** Same atomic check-and-increment shape as checkRateLimit, over the IP table instead. */
export async function checkIpRateLimit(
  admin: SupabaseClient<Database>,
  ip: string,
  action: string,
): Promise<{ allowed: boolean }> {
  const { windowMs, limit } = IP_RATE_LIMIT;
  const { data, error } = await admin.rpc("check_ip_rate_limit", {
    p_ip: ip,
    p_action: action,
    p_window_start: currentWindowStart(windowMs),
    p_limit: limit,
  });

  if (error) {
    // Fail-open here, deliberately unlike the per-user limiter: this runs on
    // every single request in the proxy, in front of the entire site. If
    // Postgres is unreachable, taking the whole app down with it would turn
    // a minor infra hiccup into a total outage — worse than the guardrail
    // it's supposed to provide. The per-user analyze limiter fails closed
    // because it's guarding one sensitive write path, not every request.
    console.error("IP rate limit check failed, allowing request", error);
    return { allowed: true };
  }

  return { allowed: data === true };
}

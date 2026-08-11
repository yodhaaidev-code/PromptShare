import "server-only";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

/**
 * Service-role Supabase client — bypasses RLS entirely. Per SKILL.md §6, this
 * may ONLY be imported by:
 *   - app/api/prompts/route.ts        (write, after /analyze already passed)
 *   - app/admin/moderation/page.tsx   (read moderation_log, after the
 *                                       ADMIN_EMAIL session check)
 *   - proxy.ts                        (site-wide IP rate limit — see
 *                                       lib/ip-rate-limit.ts)
 *
 * The `import "server-only"` line makes any accidental import from a
 * `'use client'` file a build-time error, not a runtime leak — do not remove
 * it. Never pass this client's result to a client component as a prop.
 *
 * Callers are responsible for authorization *before* calling this — this
 * client itself performs no ownership or identity checks, by design (that's
 * what RLS normally does, and this client bypasses RLS).
 */
export function createAdminClient() {
  return createSupabaseClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    },
  );
}

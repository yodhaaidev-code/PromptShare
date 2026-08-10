import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "@/types/database";

/**
 * Server-side Supabase client — anon key, RLS-scoped to the caller's session
 * cookie. Use in Server Components, Route Handlers, and Server Actions for
 * anything that should be authorized as "this specific signed-in user",
 * never for writes that need to bypass RLS (use admin.ts for that).
 *
 * `cookies()` is async in this Next.js version — always await it.
 *
 * Session-write note: `setAll` can throw when called from a Server Component
 * (cookies can only be set in a Route Handler, Server Action, or proxy). The
 * try/catch below is intentional, not an error being swallowed — proxy.ts is
 * what actually persists a refreshed session in that case. See
 * @supabase/ssr's createServerClient docs for why both must exist together.
 */
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Called from a Server Component — proxy.ts refreshes the
            // session instead. Safe to ignore here.
          }
        },
      },
    },
  );
}

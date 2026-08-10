import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@/types/database";

/**
 * Browser-side Supabase client — anon key, RLS-scoped to whatever session
 * cookie is present. This is the whole backend for shape A requests (direct
 * reads, delete own prompt, submit a rating). See SKILL.md §4.
 */
export function createClient() {
  return createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
}

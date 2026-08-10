import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

if (!url.includes("127.0.0.1") && !url.includes("localhost")) {
  throw new Error(
    "Integration tests must run against the local Supabase stack, not " +
      url +
      ". Run `supabase start` and check .env.local.",
  );
}

export function adminClient(): SupabaseClient<Database> {
  return createClient<Database>(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export interface TestUser {
  userId: string;
  email: string;
  /** Acts as this user — anon key + their real session token. */
  client: SupabaseClient<Database>;
}

/**
 * Creates a real Supabase Auth user (via the admin API) and a client
 * authenticated as them (via a real password sign-in), so RLS tests
 * exercise the actual `auth.uid()` path rather than a hand-crafted JWT.
 */
export async function createTestUser(label: string): Promise<TestUser> {
  const admin = adminClient();
  const email = `${label}-${randomUUID()}@test.local`;
  const password = "Test-password-123!";

  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error || !data.user) {
    throw error ?? new Error("createTestUser: no user returned");
  }

  const anon = createClient<Database>(url, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: signIn, error: signInError } = await anon.auth.signInWithPassword({
    email,
    password,
  });
  if (signInError || !signIn.session) {
    throw signInError ?? new Error("createTestUser: sign-in produced no session");
  }

  const client = createClient<Database>(url, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: {
      headers: { Authorization: `Bearer ${signIn.session.access_token}` },
    },
  });

  return { userId: data.user.id, email, client };
}

/** Bypasses RLS on purpose — fixture setup, not the thing under test. */
export async function createTestProfile(userId: string, username?: string) {
  const admin = adminClient();
  const finalUsername = username ?? `user_${randomUUID().slice(0, 8)}`;
  const { error } = await admin
    .from("profiles")
    .insert({ id: userId, username: finalUsername });
  if (error) throw error;
  return finalUsername;
}

/** Bypasses RLS on purpose — fixture setup for tests that need an existing prompt. */
export async function createTestPrompt(
  ownerId: string,
  overrides: Partial<{
    title: string;
    body: string;
    target_tool: Database["public"]["Tables"]["prompts"]["Row"]["target_tool"];
  }> = {},
) {
  const admin = adminClient();
  const { data, error } = await admin
    .from("prompts")
    .insert({
      user_id: ownerId,
      title: overrides.title ?? "Test prompt",
      body: overrides.body ?? "Test prompt body content.",
      source_format: "raw",
      target_tool: overrides.target_tool ?? "claude",
    })
    .select("*")
    .single();
  if (error) throw error;
  return data;
}

/** Full cascade cleanup — deleting the auth user cascades through every FK. */
export async function deleteTestUser(userId: string) {
  const admin = adminClient();
  await admin.auth.admin.deleteUser(userId);
}

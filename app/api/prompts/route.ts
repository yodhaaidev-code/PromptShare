import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { handleCreatePrompt, handleEditPrompt } from "@/lib/handlers/prompts-write-handler";

/**
 * Step ③ of the publish flow — the only route that can create or edit a
 * prompt (`prompts` has no client-facing INSERT/UPDATE policy at all; see
 * supabase/migrations/0001_init.sql). Thin wrapper — see
 * lib/handlers/prompts-write-handler.ts for the actual logic and its tests.
 */
export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims.sub;
  if (!userId) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { status, body } = await handleCreatePrompt({ userId, admin, payload });
  return NextResponse.json(body, { status });
}

export async function PATCH(request: Request) {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims.sub;
  if (!userId) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const { promptId } = (payload ?? {}) as { promptId?: unknown };
  if (typeof promptId !== "string") {
    return NextResponse.json({ error: "Missing promptId." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { status, body } = await handleEditPrompt({ userId, admin, promptId, payload });
  return NextResponse.json(body, { status });
}

import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { handleAnalyze } from "@/lib/handlers/analyze-handler";

/**
 * Step ① of the publish flow (PROJECT_TECHNICAL_ARCHITECTURE.md §2). Thin
 * on purpose — all actual logic lives in lib/handlers/analyze-handler.ts,
 * which is unit-tested directly. This file only does the two things that
 * require Next.js's request runtime: reading the session (needs
 * next/headers' cookies()) and parsing the request body.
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
  const { status, body } = await handleAnalyze({ userId, admin, payload });
  return NextResponse.json(body, { status });
}

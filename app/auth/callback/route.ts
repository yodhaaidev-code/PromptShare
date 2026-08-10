import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * OAuth callback — Supabase redirects here with a `code` query param after
 * Google/GitHub consent. Exchanges it for a session, then routes based on
 * whether a profiles row already exists for this user:
 *   - no row  -> /auth/username (first login ever for this email)
 *   - has row -> wherever they were headed (default: home)
 *
 * Params are async in this Next.js version (`ctx.params`), but this route
 * has none — only `request.url`'s search params, which are synchronous.
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next") ?? "/";

  if (!code) {
    return NextResponse.redirect(`${origin}/?error=missing_code`);
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    return NextResponse.redirect(
      `${origin}/?error=${encodeURIComponent(error.message)}`,
    );
  }

  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims.sub;

  if (!userId) {
    return NextResponse.redirect(`${origin}/?error=no_session`);
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("id")
    .eq("id", userId)
    .maybeSingle();

  if (!profile) {
    return NextResponse.redirect(`${origin}/auth/username`);
  }

  return NextResponse.redirect(`${origin}${next}`);
}

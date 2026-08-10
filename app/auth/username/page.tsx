import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { UsernameForm } from "@/components/auth/username-form";

/**
 * Wireframe Sheet 01, State B. Only reachable by an authenticated user who
 * doesn't have a profiles row yet — returning users skip straight past this
 * (PROJECT_SCOPE_AND_USER_JOURNEY.md §3.3).
 */
export default async function UsernameSetupPage() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims.sub;

  if (!userId) {
    redirect("/");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("id")
    .eq("id", userId)
    .maybeSingle();

  if (profile) {
    redirect("/");
  }

  return (
    <main className="min-h-screen flex flex-col items-center justify-center gap-6 px-4">
      <div className="w-full max-w-xs text-center">
        <h1 className="text-xl font-bold uppercase tracking-wide mb-1">
          Choose your <span className="text-accent">username</span>
        </h1>
        <p className="text-sm text-ink-soft mb-6">
          This is how you&apos;ll show up on your posts and the leaderboard.
        </p>
        <UsernameForm userId={userId} />
      </div>
    </main>
  );
}

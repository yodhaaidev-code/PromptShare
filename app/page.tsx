import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { SignInButtons } from "@/components/auth/sign-in-buttons";
import { SignOutButton } from "@/components/auth/sign-out-button";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { next } = await searchParams;
  const nextPath = typeof next === "string" ? next : undefined;

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims.sub;

  let username: string | null = null;
  if (userId) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("username")
      .eq("id", userId)
      .maybeSingle();
    username = profile?.username ?? null;
  }

  return (
    <main className="min-h-screen flex flex-col items-center justify-center gap-8 px-4">
      <div className="text-center">
        <h1 className="text-3xl font-bold tracking-wide uppercase mb-2">
          Prompt<span className="text-accent">Share</span>
        </h1>
        <p className="text-sm text-ink-soft">Proven prompts, ready to use.</p>
      </div>

      <nav className="flex gap-3">
        <Link href="/search" className="badge hover:border-accent/70 hover:text-accent">
          Search
        </Link>
        <Link href="/leaderboard" className="badge hover:border-accent/70 hover:text-accent">
          Leaderboard
        </Link>
      </nav>

      {username ? (
        <div className="flex flex-col items-center gap-4">
          <p className="text-sm">
            signed in as <span className="text-accent">@{username}</span>
          </p>
          <div className="flex gap-3">
            <Link href="/post" className="btn btn-accent">
              Post a prompt
            </Link>
            <SignOutButton />
          </div>
        </div>
      ) : (
        <SignInButtons next={nextPath} />
      )}
    </main>
  );
}

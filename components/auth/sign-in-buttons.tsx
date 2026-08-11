"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { GoogleIcon, GitHubIcon } from "@/components/auth/provider-icons";

type Provider = "google" | "github";

/**
 * Wireframe Sheet 01, State A. `signInWithOAuth` redirects the browser to
 * the provider's consent screen itself — there's nothing to navigate to
 * manually after calling it.
 */
export function SignInButtons({ next }: { next?: string }) {
  const [pending, setPending] = useState<Provider | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function signIn(provider: Provider) {
    setError(null);
    setPending(provider);
    const supabase = createClient();
    const callbackUrl = new URL("/auth/callback", window.location.origin);
    if (next) callbackUrl.searchParams.set("next", next);
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: callbackUrl.toString(),
      },
    });
    if (error) {
      setError(error.message);
      setPending(null);
    }
  }

  return (
    <div className="flex flex-col gap-3 w-full max-w-xs">
      <button
        type="button"
        onClick={() => signIn("google")}
        disabled={pending !== null}
        className="btn w-full flex items-center justify-center gap-3"
      >
        <GoogleIcon />
        {pending === "google" ? "Redirecting…" : "Continue with Google"}
      </button>
      <button
        type="button"
        onClick={() => signIn("github")}
        disabled={pending !== null}
        className="btn w-full flex items-center justify-center gap-3"
      >
        <GitHubIcon />
        {pending === "github" ? "Redirecting…" : "Continue with GitHub"}
      </button>
      {error && <p className="text-sm text-danger">{error}</p>}
      <p className="text-xs text-ink-faint text-center">
        No account? Browsing and downloading never require one — sign in only
        to post or rate.
      </p>
    </div>
  );
}

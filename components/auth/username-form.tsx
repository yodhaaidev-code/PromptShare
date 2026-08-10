"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { normalizeUsername, usernameFormatError } from "@/lib/username";

type Status = "idle" | "checking" | "available" | "taken" | "invalid";

export function UsernameForm({ userId }: { userId: string }) {
  const router = useRouter();
  const supabase = createClient();

  const [raw, setRaw] = useState("");
  const [dbStatus, setDbStatus] = useState<"idle" | "checking" | "available" | "taken">(
    "idle",
  );
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const username = normalizeUsername(raw);
  // Derived, not stored: format validity is a pure function of `username`,
  // so it doesn't need an effect or its own state (see the eslint
  // react-hooks/set-state-in-effect rule this used to trip).
  const formatError = username.length > 0 ? usernameFormatError(username) : null;

  // Debounced real-time availability check, per
  // PROJECT_SCOPE_AND_USER_JOURNEY.md §3.3 ("checked in real time as they
  // type"). Runs a plain SELECT — profiles is publicly readable, so this
  // needs no server route (shape A). Only runs when there's actually
  // something valid to check — the empty/invalid cases are handled by the
  // derived `status` below, not by mirroring them into state here.
  useEffect(() => {
    if (username.length === 0 || formatError) {
      return;
    }

    const timeout = setTimeout(async () => {
      setDbStatus("checking");
      const { data } = await supabase
        .from("profiles")
        .select("id")
        .eq("username", username)
        .maybeSingle();
      setDbStatus(data ? "taken" : "available");
    }, 350);

    return () => clearTimeout(timeout);
  }, [username, formatError, supabase]);

  const status: Status =
    username.length === 0 ? "idle" : formatError ? "invalid" : dbStatus;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (status !== "available") return;

    setSubmitting(true);
    setSubmitError(null);

    const { error } = await supabase
      .from("profiles")
      .insert({ id: userId, username });

    if (error) {
      // The DB CHECK constraint is the real enforcement; this surfaces it
      // if something slipped past the client-side check above.
      setSubmitError(
        error.message.includes("check")
          ? "That username isn't allowed."
          : "That username was just taken — try another.",
      );
      setSubmitting(false);
      return;
    }

    router.push("/");
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <div className="text-left">
        <label htmlFor="username" className="sr-only">
          Username
        </label>
        <div className="input flex items-center justify-between focus-within:border-accent">
          <input
            id="username"
            name="username"
            autoComplete="off"
            spellCheck={false}
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
            placeholder="promptguy_23"
            className="bg-transparent outline-none text-sm flex-1"
          />
          <StatusPill status={status} />
        </div>
        {formatError && status === "invalid" && (
          <p className="text-xs text-danger mt-1">{formatError}</p>
        )}
      </div>

      <button type="submit" disabled={status !== "available" || submitting} className="btn btn-accent w-full">
        {submitting ? "Saving…" : "Continue"}
      </button>

      {submitError && <p className="text-xs text-danger">{submitError}</p>}

      <p className="text-xs text-ink-faint">
        Usernames are case-insensitive and can&apos;t be changed later.
      </p>
    </form>
  );
}

function StatusPill({ status }: { status: Status }) {
  if (status === "idle") return null;
  const label =
    status === "checking"
      ? "checking…"
      : status === "available"
        ? "available"
        : status === "taken"
          ? "taken"
          : "invalid";
  const color =
    status === "available"
      ? "text-accent"
      : status === "checking"
        ? "text-ink-faint"
        : "text-danger";
  return <span className={`text-xs ${color}`}>{label}</span>;
}

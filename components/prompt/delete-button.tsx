"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

/**
 * Direct client -> Supabase (shape A) — deleting doesn't need the safety
 * check, so it's RLS-protected (owner-only), not routed through a server
 * endpoint. See PROJECT_TECHNICAL_ARCHITECTURE.md §2.
 */
export function DeletePromptButton({ promptId }: { promptId: string }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDelete() {
    setDeleting(true);
    setError(null);
    const supabase = createClient();
    const { error } = await supabase.from("prompts").delete().eq("id", promptId);
    if (error) {
      setError("Failed to delete — try again.");
      setDeleting(false);
      return;
    }
    router.push("/");
    router.refresh();
  }

  if (!confirming) {
    return (
      <button type="button" onClick={() => setConfirming(true)} className="btn btn-danger">
        Delete
      </button>
    );
  }

  return (
    <span className="flex items-center gap-3">
      <span className="text-sm text-ink-soft">Delete this prompt?</span>
      <button type="button" onClick={handleDelete} disabled={deleting} className="btn btn-danger">
        {deleting ? "Deleting…" : "Confirm"}
      </button>
      <button type="button" onClick={() => setConfirming(false)} className="btn-ghost text-sm">
        Cancel
      </button>
      {error && <span className="text-xs text-danger">{error}</span>}
    </span>
  );
}

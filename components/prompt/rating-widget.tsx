"use client";

import { useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

interface RatingWidgetProps {
  promptId: string;
  isLoggedIn: boolean;
  isOwner: boolean;
  initialValue: number | null;
}

/**
 * Wireframe Sheet 04's three states. All three paths (insert, update,
 * self-rating) are direct-client -> Supabase (shape A) — RLS already
 * enforces the self-rating block and one-rating-per-user upsert at the DB
 * layer (see tests/integration/ratings.test.ts); this widget just presents
 * the three states, it isn't the actual enforcement.
 */
export function RatingWidget({ promptId, isLoggedIn, isOwner, initialValue }: RatingWidgetProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [value, setValue] = useState(initialValue);
  const [hasRated, setHasRated] = useState(initialValue !== null);
  const [hovered, setHovered] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (isOwner) {
    return <p className="label">You can&apos;t rate your own prompt.</p>;
  }

  if (!isLoggedIn) {
    return (
      <Link href={`/?next=${encodeURIComponent(pathname)}`} className="btn">
        Sign in to rate
      </Link>
    );
  }

  async function submitRating(rating: number) {
    setSubmitting(true);
    setError(null);
    const supabase = createClient();

    const { data: claims } = await supabase.auth.getClaims();
    const userId = claims?.claims.sub;
    if (!userId) {
      setSubmitting(false);
      return;
    }

    const { error: rpcError } = hasRated
      ? await supabase
          .from("ratings")
          .update({ value: rating })
          .eq("prompt_id", promptId)
          .eq("user_id", userId)
      : await supabase.from("ratings").insert({ prompt_id: promptId, user_id: userId, value: rating });

    if (rpcError) {
      setError("Couldn't save your rating — try again.");
      setSubmitting(false);
      return;
    }

    setValue(rating);
    setHasRated(true);
    setSubmitting(false);
    router.refresh(); // refresh the page's server-fetched aggregate
  }

  const displayValue = hovered ?? value ?? 0;

  return (
    <div className="flex flex-col gap-1">
      <div className="flex gap-0.5" role="radiogroup" aria-label="Rate this prompt">
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            role="radio"
            aria-checked={value === star}
            aria-label={`${star} star${star > 1 ? "s" : ""}`}
            disabled={submitting}
            onClick={() => submitRating(star)}
            onMouseEnter={() => setHovered(star)}
            onMouseLeave={() => setHovered(null)}
            className={`text-lg leading-none transition-colors duration-150 disabled:opacity-50 ${
              star <= displayValue ? "text-accent" : "text-ink-faint hover:text-accent/70"
            }`}
          >
            {star <= displayValue ? "★" : "☆"}
          </button>
        ))}
      </div>
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}

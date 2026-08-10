"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import type { TargetTool } from "@/types/database";

const TARGET_TOOLS: { value: TargetTool | ""; label: string }[] = [
  { value: "", label: "Any tool" },
  { value: "claude", label: "Claude" },
  { value: "chatgpt", label: "ChatGPT" },
  { value: "gemini", label: "Gemini" },
  { value: "midjourney", label: "Midjourney" },
  { value: "dalle", label: "DALL·E" },
  { value: "other", label: "Other" },
];

const SORTS = [
  { value: "relevance", label: "Relevance" },
  { value: "rating", label: "Rating" },
  { value: "downloads", label: "Downloads" },
  { value: "newest", label: "Newest" },
];

/**
 * Search state lives in the URL (searchParams), not component state — the
 * page itself is a server component that re-queries on navigation. This
 * client component's only job is turning input into URL updates, debounced
 * for the text field so it doesn't re-navigate on every keystroke.
 */
export function SearchForm() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [query, setQuery] = useState(searchParams.get("q") ?? "");

  useEffect(() => {
    const timeout = setTimeout(() => {
      updateParam("q", query || null);
    }, 350);
    return () => clearTimeout(timeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only re-run on query change, not on every param/router identity change
  }, [query]);

  function updateParam(key: string, value: string | null) {
    const params = new URLSearchParams(searchParams.toString());
    if (value) params.set(key, value);
    else params.delete(key);
    router.push(`${pathname}?${params.toString()}`);
  }

  return (
    <div className="flex flex-col gap-3">
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search prompts — e.g. 'cold outreach email'"
        className="input w-full"
      />
      <div className="flex flex-wrap gap-3 text-sm">
        <select
          value={searchParams.get("tool") ?? ""}
          onChange={(e) => updateParam("tool", e.target.value || null)}
          className="input"
        >
          {TARGET_TOOLS.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
        <select
          value={searchParams.get("sort") ?? "relevance"}
          onChange={(e) => updateParam("sort", e.target.value)}
          className="input"
        >
          {SORTS.map((s) => (
            <option key={s.value} value={s.value}>
              Sort: {s.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

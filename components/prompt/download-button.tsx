"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { SourceFormat, TargetTool } from "@/types/database";

interface DownloadPayload {
  id: string;
  title: string;
  body: string;
  targetTool: TargetTool;
  sourceFormat: SourceFormat;
  labels: string[];
}

/**
 * Fully client-side, direct-to-Supabase (shape A) — no server route. Works
 * for anonymous visitors: the RPC has no auth requirement, and the JSON
 * file is assembled from data the page already fetched, not re-fetched
 * server-side. See PROJECT_TECHNICAL_ARCHITECTURE.md §6.
 */
export function DownloadButton({ prompt }: { prompt: DownloadPayload }) {
  const [downloading, setDownloading] = useState(false);

  async function handleDownload() {
    setDownloading(true);

    const supabase = createClient();
    // Best-effort — a failed count bump shouldn't block the download the
    // visitor actually came for.
    await supabase.rpc("increment_download_count", { p_prompt_id: prompt.id }).then(
      () => {},
      () => {},
    );

    const json = JSON.stringify(
      {
        title: prompt.title,
        body: prompt.body,
        targetTool: prompt.targetTool,
        sourceFormat: prompt.sourceFormat,
        labels: prompt.labels,
      },
      null,
      2,
    );
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${slugify(prompt.title)}.json`;
    a.click();
    URL.revokeObjectURL(url);

    setDownloading(false);
  }

  return (
    <button
      type="button"
      onClick={handleDownload}
      disabled={downloading}
      className="btn btn-accent"
    >
      {downloading ? "Preparing…" : "Download JSON"}
    </button>
  );
}

export function slugify(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "") || "prompt"
  );
}

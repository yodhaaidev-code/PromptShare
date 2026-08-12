"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { parsePromptFile } from "@/lib/parse-prompt-file";
import { TARGET_TOOLS } from "@/lib/target-tools";
import { MAX_UPLOAD_FILE_BYTES } from "@/lib/prompt-limits";
import { RATE_LIMIT_WAIT_MS } from "@/lib/bulk-upload-config";
import type { SourceFormat, TargetTool } from "@/types/database";

type EntryStatus = "pending" | "checking" | "rate-limited" | "publishing" | "published" | "rejected";

interface Entry {
  id: string;
  filename: string;
  title: string;
  targetTool: TargetTool;
  body: string;
  sourceFormat: SourceFormat;
  status: EntryStatus;
  message?: string;
  promptId?: string;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const STATUS_LABEL: Record<EntryStatus, string> = {
  pending: "pending",
  checking: "checking…",
  "rate-limited": "waiting (rate limit)…",
  publishing: "publishing…",
  published: "published",
  rejected: "rejected",
};

/**
 * Bulk sibling of PromptComposer — same two-step analyze-then-publish flow
 * per prompt (see lib/handlers/{analyze,prompts-write}-handler.ts), just
 * looped across multiple files instead of one interactive form. Every file
 * still goes through the real safety check individually; this only
 * automates the repetitive clicking, not the moderation gate itself.
 */
export function BulkComposer() {
  const router = useRouter();
  const [entries, setEntries] = useState<Entry[]>([]);
  const [running, setRunning] = useState(false);

  function updateEntry(id: string, patch: Partial<Entry>) {
    setEntries((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  }

  async function handleFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    const parsed: Entry[] = [];

    for (const file of files) {
      if (file.size > MAX_UPLOAD_FILE_BYTES) {
        parsed.push({
          id: crypto.randomUUID(),
          filename: file.name,
          title: file.name,
          targetTool: "other",
          body: "",
          sourceFormat: "txt",
          status: "rejected",
          message: `File is ${(file.size / 1_000_000).toFixed(2)}MB — the limit is ${(MAX_UPLOAD_FILE_BYTES / 1_000_000).toFixed(1)}MB.`,
        });
        continue;
      }
      const text = await file.text();
      const parsedFile = parsePromptFile(file.name, text);
      parsed.push({ id: crypto.randomUUID(), filename: file.name, ...parsedFile, status: "pending" });
    }

    setEntries(parsed);
    e.target.value = "";
  }

  async function publishOne(entry: Entry) {
    updateEntry(entry.id, { status: "checking", message: undefined });

    const analyzeBody = JSON.stringify({
      title: entry.title,
      body: entry.body,
      targetTool: entry.targetTool,
      sourceFormat: entry.sourceFormat,
    });

    try {
      let analyzeRes = await fetch("/api/prompts/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: analyzeBody,
      });

      while (analyzeRes.status === 429) {
        updateEntry(entry.id, { status: "rate-limited" });
        await sleep(RATE_LIMIT_WAIT_MS);
        updateEntry(entry.id, { status: "checking" });
        analyzeRes = await fetch("/api/prompts/analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: analyzeBody,
        });
      }

      const analyzeData = await analyzeRes.json();

      if (!analyzeRes.ok || analyzeData.safe === false) {
        updateEntry(entry.id, {
          status: "rejected",
          message: analyzeData.reason ?? analyzeData.error ?? "Rejected by the safety check.",
        });
        return;
      }

      updateEntry(entry.id, { status: "publishing" });

      const publishRes = await fetch("/api/prompts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: entry.title,
          body: entry.body,
          targetTool: entry.targetTool,
          sourceFormat: entry.sourceFormat,
          suggestedLabels: analyzeData.suggestedLabels,
          chosenLabels: analyzeData.suggestedLabels,
          approvalToken: analyzeData.approvalToken,
          approvalExpiresAt: analyzeData.approvalExpiresAt,
        }),
      });
      const publishData = await publishRes.json();

      if (!publishRes.ok) {
        updateEntry(entry.id, {
          status: "rejected",
          message: publishData.error ?? "Failed to publish.",
        });
        return;
      }

      updateEntry(entry.id, { status: "published", promptId: publishData.prompt.id });
    } catch {
      // Network failure or a non-JSON error response — without this, an
      // exception here would break out of publishAll's loop entirely,
      // silently abandoning every remaining file in the batch with the UI
      // stuck showing "Publishing…".
      updateEntry(entry.id, {
        status: "rejected",
        message: "Something went wrong — please try again for this file.",
      });
    }
  }

  async function publishAll() {
    setRunning(true);
    for (const entry of entries) {
      if (entry.status !== "pending") continue;
      await publishOne(entry);
    }
    setRunning(false);
    router.refresh();
  }

  const publishedCount = entries.filter((e) => e.status === "published").length;
  const canPublish = !running && entries.some((e) => e.status === "pending");

  return (
    <div className="flex flex-col gap-4">
      <div>
        <input
          type="file"
          multiple
          accept=".md,.txt,.json"
          onChange={handleFiles}
          disabled={running}
          className="text-sm text-ink-soft file:mr-3 file:cursor-pointer file:border file:border-line file:rounded-none file:bg-transparent file:px-4 file:py-2 file:font-mono file:text-sm file:uppercase file:tracking-wide file:text-ink file:transition-colors file:duration-150 hover:file:border-accent/70 hover:file:text-accent"
        />
        <p className="text-xs text-ink-faint mt-1">
          Select multiple .md/.txt/.json files. Each one still goes through the same safety check
          individually before publishing — this just automates clicking through the form N times.
        </p>
      </div>

      {entries.length > 0 && (
        <>
          <div className="flex flex-col gap-3">
            {entries.map((entry) => (
              <div key={entry.id} className="panel p-3 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-ink-faint font-mono truncate">{entry.filename}</span>
                  <span className="badge">{STATUS_LABEL[entry.status]}</span>
                </div>
                <div className="flex gap-2">
                  <input
                    value={entry.title}
                    onChange={(e) => updateEntry(entry.id, { title: e.target.value })}
                    disabled={running || entry.status !== "pending"}
                    className="input flex-1 text-sm"
                    placeholder="title"
                  />
                  <select
                    value={entry.targetTool}
                    onChange={(e) =>
                      updateEntry(entry.id, { targetTool: e.target.value as TargetTool })
                    }
                    disabled={running || entry.status !== "pending"}
                    className="input text-sm"
                  >
                    {TARGET_TOOLS.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
                {entry.status === "published" && entry.promptId && (
                  <a href={`/p/${entry.promptId}`} className="link text-xs">
                    view →
                  </a>
                )}
                {entry.message && <p className="text-xs text-danger">{entry.message}</p>}
              </div>
            ))}
          </div>

          <div className="flex items-center gap-4">
            <button type="button" onClick={publishAll} disabled={!canPublish} className="btn btn-accent">
              {running ? "Publishing…" : `Publish all (${entries.filter((e) => e.status === "pending").length})`}
            </button>
            {publishedCount > 0 && (
              <p className="text-sm text-ink-soft">
                {publishedCount} / {entries.length} published
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}

"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { MAX_PROMPT_BODY_LENGTH, MAX_UPLOAD_FILE_BYTES, bodyLengthError } from "@/lib/prompt-limits";
import { TARGET_TOOLS } from "@/lib/target-tools";
import type { SourceFormat, TargetTool } from "@/types/database";

type Phase = "editing" | "checking" | "rejected" | "picking-labels" | "publishing" | "published";

interface AnalyzeSuccess {
  safe: true;
  suggestedLabels: string[];
  approvalToken: string;
  approvalExpiresAt: number;
}
interface AnalyzeFailure {
  safe: false;
  reason: string;
}

export interface ExistingPrompt {
  id: string;
  title: string;
  body: string;
  targetTool: TargetTool;
  sourceFormat: SourceFormat;
}

export function PromptComposer({ existingPrompt }: { existingPrompt?: ExistingPrompt }) {
  const router = useRouter();
  const isEditing = Boolean(existingPrompt);

  const [inputMethod, setInputMethod] = useState<"paste" | "upload">("paste");
  const [title, setTitle] = useState(existingPrompt?.title ?? "");
  const [body, setBody] = useState(existingPrompt?.body ?? "");
  const [sourceFormat, setSourceFormat] = useState<SourceFormat>(
    existingPrompt?.sourceFormat ?? "raw",
  );
  const [targetTool, setTargetTool] = useState<TargetTool>(existingPrompt?.targetTool ?? "claude");
  const [fileError, setFileError] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);

  const [phase, setPhase] = useState<Phase>("editing");
  const [rejectionReason, setRejectionReason] = useState<string | null>(null);
  const [suggestedLabels, setSuggestedLabels] = useState<string[]>([]);
  const [chosenLabels, setChosenLabels] = useState<Set<string>>(new Set());
  const [approval, setApproval] = useState<{ token: string; expiresAt: number } | null>(null);
  const [publishError, setPublishError] = useState<string | null>(null);

  const bodyError = useMemo(() => (body.length > 0 ? bodyLengthError(body) : null), [body]);
  const canSubmit =
    title.trim().length > 0 && body.length > 0 && !bodyError && !fileError && phase === "editing";

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > MAX_UPLOAD_FILE_BYTES) {
      setFileError(
        `File is ${(file.size / 1_000_000).toFixed(2)}MB — the limit is ${(MAX_UPLOAD_FILE_BYTES / 1_000_000).toFixed(1)}MB.`,
      );
      return;
    }

    const ext = file.name.split(".").pop()?.toLowerCase();
    const format: SourceFormat = ext === "json" ? "json" : ext === "md" ? "md" : "txt";

    const text = await file.text();
    setFileError(null);
    setFileName(file.name);
    setBody(text);
    setSourceFormat(format);
  }

  function resetToEditing() {
    setPhase("editing");
    setRejectionReason(null);
    setSuggestedLabels([]);
    setChosenLabels(new Set());
    setApproval(null);
    setPublishError(null);
  }

  async function handleCheck() {
    setPhase("checking");
    setPublishError(null);

    try {
      const res = await fetch("/api/prompts/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, body, targetTool, sourceFormat }),
      });

      if (res.status === 429) {
        setRejectionReason("Too many submissions — wait a minute and try again.");
        setPhase("rejected");
        return;
      }

      const data = (await res.json()) as AnalyzeSuccess | AnalyzeFailure | { error: string };

      if (!res.ok && "error" in data) {
        setRejectionReason(data.error);
        setPhase("rejected");
        return;
      }

      if ("safe" in data && !data.safe) {
        setRejectionReason(data.reason);
        setPhase("rejected");
        return;
      }

      const success = data as AnalyzeSuccess;
      setSuggestedLabels(success.suggestedLabels);
      setChosenLabels(new Set(success.suggestedLabels)); // pre-select all suggestions
      setApproval({ token: success.approvalToken, expiresAt: success.approvalExpiresAt });
      setPhase("picking-labels");
    } catch {
      // Network failure, or a response that wasn't even valid JSON (an
      // uncaught server-side error that never reached the safety check's
      // own try/catch, e.g. the rate-limit check itself failing) — without
      // this, phase would stay stuck on "checking" forever with no way to
      // recover except reloading the page.
      setRejectionReason("Something went wrong — please try again in a moment.");
      setPhase("rejected");
    }
  }

  function toggleLabel(label: string) {
    setChosenLabels((prev) => {
      const next = new Set(prev);
      if (next.has(label)) next.delete(label);
      else next.add(label);
      return next;
    });
  }

  async function handlePublish() {
    if (!approval) return;
    setPhase("publishing");
    setPublishError(null);

    try {
      const res = await fetch("/api/prompts", {
        method: isEditing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(isEditing ? { promptId: existingPrompt!.id } : {}),
          title,
          body,
          targetTool,
          sourceFormat,
          suggestedLabels,
          chosenLabels: [...chosenLabels],
          approvalToken: approval.token,
          approvalExpiresAt: approval.expiresAt,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setPublishError(data.error ?? "Failed to publish.");
        setPhase("picking-labels");
        return;
      }

      setPhase("published");
      router.push(`/p/${data.prompt.id}`);
    } catch {
      // Same reasoning as handleCheck's catch — a network failure or a
      // non-JSON error response here would otherwise leave phase stuck on
      // "publishing" forever.
      setPublishError("Something went wrong — please try again.");
      setPhase("picking-labels");
    }
  }

  if (phase === "published") {
    return (
      <p className="text-sm text-ink-soft">
        {isEditing ? "Saved" : "Published"} — redirecting…
      </p>
    );
  }

  if (phase === "picking-labels") {
    return (
      <div className="flex flex-col gap-4">
        <div className="panel p-4">
          <p className="label mb-3">Pick labels for this prompt</p>
          <div className="flex flex-wrap gap-2">
            {suggestedLabels.map((label) => (
              <button
                key={label}
                type="button"
                onClick={() => toggleLabel(label)}
                className={`chip ${chosenLabels.has(label) ? "chip-on" : ""}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        {publishError && <p className="text-sm text-danger">{publishError}</p>}
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={handlePublish}
            disabled={phase !== "picking-labels"}
            className="btn btn-accent"
          >
            {isEditing ? "Save changes" : "Publish"}
          </button>
          <button type="button" onClick={resetToEditing} className="btn-ghost text-sm">
            Back to editing
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setInputMethod("paste")}
          className={`chip ${inputMethod === "paste" ? "chip-on" : ""}`}
        >
          paste text
        </button>
        <button
          type="button"
          onClick={() => setInputMethod("upload")}
          className={`chip ${inputMethod === "upload" ? "chip-on" : ""}`}
        >
          upload .md / .json / .txt
        </button>
      </div>

      {inputMethod === "paste" ? (
        <div>
          <textarea
            value={body}
            onChange={(e) => {
              setBody(e.target.value);
              setSourceFormat("raw");
            }}
            placeholder="Paste your prompt here…"
            rows={10}
            className="input w-full"
          />
          <p className="text-xs text-ink-faint mt-1 text-right">
            {body.length.toLocaleString()} / {MAX_PROMPT_BODY_LENGTH.toLocaleString()}
          </p>
        </div>
      ) : (
        <div>
          <input
            type="file"
            accept=".md,.txt,.json"
            onChange={handleFileChange}
            className="text-sm text-ink-soft file:mr-3 file:cursor-pointer file:border file:border-line file:rounded-none file:bg-transparent file:px-4 file:py-2 file:font-mono file:text-sm file:uppercase file:tracking-wide file:text-ink file:transition-colors file:duration-150 hover:file:border-accent/70 hover:file:text-accent"
          />
          {fileName && <p className="text-xs text-ink-faint mt-1">Loaded: {fileName}</p>}
        </div>
      )}
      {(bodyError || fileError) && <p className="text-xs text-danger">{bodyError ?? fileError}</p>}

      <div>
        <label htmlFor="title" className="label block mb-1">
          title
        </label>
        <input
          id="title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Cold outreach email that gets replies"
          maxLength={200}
          className="input w-full"
        />
      </div>

      <div>
        <label htmlFor="target-tool" className="label block mb-1">
          target ai tool
        </label>
        <select
          id="target-tool"
          value={targetTool}
          onChange={(e) => setTargetTool(e.target.value as TargetTool)}
          className="input w-full"
        >
          {TARGET_TOOLS.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </div>

      {phase === "rejected" && (
        <div className="panel border-danger p-3">
          <p className="label text-danger mb-1">didn&apos;t pass the safety check</p>
          <p className="text-sm">{rejectionReason}</p>
        </div>
      )}

      <button
        type="button"
        onClick={phase === "rejected" ? resetToEditing : handleCheck}
        disabled={phase === "checking" || (phase === "editing" && !canSubmit)}
        className="btn btn-accent"
      >
        {phase === "checking"
          ? "Checking…"
          : phase === "rejected"
            ? "Edit & resubmit"
            : isEditing
              ? "Check & Save"
              : "Check & Publish"}
      </button>
    </div>
  );
}

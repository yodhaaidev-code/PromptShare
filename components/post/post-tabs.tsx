"use client";

import { useState } from "react";
import { PromptComposer } from "@/components/post/prompt-composer";
import { BulkComposer } from "@/components/post/bulk-composer";

export function PostTabs() {
  const [mode, setMode] = useState<"single" | "bulk">("single");

  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setMode("single")}
          className={`chip ${mode === "single" ? "chip-on" : ""}`}
        >
          single
        </button>
        <button
          type="button"
          onClick={() => setMode("bulk")}
          className={`chip ${mode === "bulk" ? "chip-on" : ""}`}
        >
          bulk upload
        </button>
      </div>
      {mode === "single" ? <PromptComposer /> : <BulkComposer />}
    </div>
  );
}

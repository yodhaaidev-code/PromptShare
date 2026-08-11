"use client";

import { useState } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import type { SourceFormat } from "@/types/database";
import { JsonTreeView } from "@/components/prompt/json-tree-view";

function JsonPreview({ body }: { body: string }) {
  let data: unknown;
  try {
    data = JSON.parse(body);
  } catch {
    return (
      <p className="text-sm text-danger">
        This doesn&apos;t parse as valid JSON — showing raw text instead.
      </p>
    );
  }

  return <JsonTreeView data={data as Parameters<typeof JsonTreeView>[0]["data"]} />;
}

// Grayscale throughout (ink family only) — the app's accent color reads as
// red/maroon, which doesn't belong on rendered prompt content, only on
// interactive/brand chrome elsewhere in the app.
const markdownComponents: Components = {
  h1: (props) => (
    <h1 className="text-lg font-bold uppercase tracking-wide mt-4 mb-2 first:mt-0" {...props} />
  ),
  h2: (props) => (
    <h2 className="text-base font-bold uppercase tracking-wide mt-4 mb-2 first:mt-0" {...props} />
  ),
  h3: (props) => <h3 className="text-sm font-bold uppercase tracking-wide mt-3 mb-1" {...props} />,
  p: (props) => <p className="text-sm leading-relaxed mb-3" {...props} />,
  strong: (props) => <strong className="font-bold text-ink" {...props} />,
  em: (props) => <em className="italic" {...props} />,
  ul: (props) => <ul className="list-disc list-outside pl-5 mb-3 text-sm space-y-1" {...props} />,
  ol: (props) => <ol className="list-decimal list-outside pl-5 mb-3 text-sm space-y-1" {...props} />,
  li: (props) => <li {...props} />,
  a: (props) => <a className="link" target="_blank" rel="noreferrer" {...props} />,
  blockquote: (props) => (
    <blockquote className="border-l-2 border-line-bright pl-3 text-ink-soft italic mb-3" {...props} />
  ),
  hr: () => <hr className="border-line my-4" />,
  // A background box (not color) marks inline code — react-markdown v9+
  // doesn't tell this component whether a `code` node is inline or fenced,
  // so `pre` below overrides this back to plain text for fenced blocks.
  code: (props) => (
    <code
      className="font-mono text-xs text-ink bg-panel-raised border border-line px-1 py-0.5"
      {...props}
    />
  ),
  pre: (props) => (
    <pre
      className="panel p-3 overflow-x-auto mb-3 text-xs [&_code]:border-none [&_code]:bg-transparent [&_code]:p-0"
      {...props}
    />
  ),
  table: (props) => <table className="w-full text-sm border-collapse mb-3" {...props} />,
  th: (props) => <th className="border border-line px-2 py-1 text-left label" {...props} />,
  td: (props) => <td className="border border-line px-2 py-1" {...props} />,
};

function MarkdownPreview({ body }: { body: string }) {
  return (
    <div className="panel p-4">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
        {body}
      </ReactMarkdown>
    </div>
  );
}

/**
 * Raw/Preview toggle for the prompt detail page. Only `md` and `json`
 * source formats get a Preview tab — `raw`/`txt` have nothing meaningfully
 * different to render, so they skip straight to the plain view with no
 * toggle at all.
 */
export function PromptBodyView({
  body,
  sourceFormat,
}: {
  body: string;
  sourceFormat: SourceFormat;
}) {
  const supportsPreview = sourceFormat === "md" || sourceFormat === "json";
  const [view, setView] = useState<"preview" | "raw">(supportsPreview ? "preview" : "raw");

  return (
    <div className="flex flex-col gap-2">
      {supportsPreview && (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setView("preview")}
            className={`chip ${view === "preview" ? "chip-on" : ""}`}
          >
            preview
          </button>
          <button
            type="button"
            onClick={() => setView("raw")}
            className={`chip ${view === "raw" ? "chip-on" : ""}`}
          >
            raw
          </button>
        </div>
      )}

      {view === "preview" && sourceFormat === "md" ? (
        <MarkdownPreview body={body} />
      ) : view === "preview" && sourceFormat === "json" ? (
        <JsonPreview body={body} />
      ) : (
        <pre className="panel p-4 text-sm whitespace-pre-wrap">{body}</pre>
      )}
    </div>
  );
}

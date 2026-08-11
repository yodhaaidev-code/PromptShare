"use client";

import { useState } from "react";

type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

function isExpandable(value: JsonValue): value is JsonValue[] | { [key: string]: JsonValue } {
  return typeof value === "object" && value !== null;
}

function PrimitiveValue({ value }: { value: string | number | boolean | null }) {
  if (value === null) return <span className="text-ink-faint italic">null</span>;
  if (typeof value === "string") return <span className="text-ink-soft">&quot;{value}&quot;</span>;
  return <span className="text-ink-soft">{String(value)}</span>;
}

/**
 * One node in the tree — a key/index label plus either a primitive value or
 * a collapsible bracket for objects/arrays. Deliberately grayscale (the ink
 * family only): the app's accent color reads as red/maroon, which is wrong
 * for "just data" and was flagged as such — hierarchy here comes from
 * brightness (keys brighter than values, punctuation faintest), not hue.
 */
function JsonTreeNode({
  label,
  value,
  defaultCollapsed,
}: {
  label?: string;
  value: JsonValue;
  defaultCollapsed: boolean;
}) {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);

  if (!isExpandable(value)) {
    return (
      <div className="flex gap-1 font-mono text-sm leading-6">
        {label !== undefined && <span className="text-ink">{label}:</span>}
        <PrimitiveValue value={value} />
      </div>
    );
  }

  const isArray = Array.isArray(value);
  const entries: [string, JsonValue][] = isArray
    ? value.map((v, i) => [String(i), v])
    : Object.entries(value);
  const [open, close] = isArray ? ["[", "]"] : ["{", "}"];

  if (entries.length === 0) {
    return (
      <div className="flex gap-1 font-mono text-sm leading-6">
        {label !== undefined && <span className="text-ink">{label}:</span>}
        <span className="text-ink-faint">
          {open}
          {close}
        </span>
      </div>
    );
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => setCollapsed((c) => !c)}
        aria-expanded={!collapsed}
        className="flex items-center gap-1 font-mono text-sm leading-6 hover:text-ink transition-colors duration-150"
      >
        <span className="text-ink-faint w-3 inline-block">{collapsed ? "▶" : "▼"}</span>
        {label !== undefined && <span className="text-ink">{label}:</span>}
        <span className="text-ink-faint">{open}</span>
        {collapsed && (
          <span className="text-ink-faint">
            {" "}
            … {entries.length} {isArray ? "items" : "keys"} {close}
          </span>
        )}
      </button>
      {!collapsed && (
        <>
          <div className="ml-1.5 pl-3 border-l border-line">
            {entries.map(([key, child]) => (
              <JsonTreeNode key={key} label={key} value={child} defaultCollapsed={defaultCollapsed} />
            ))}
          </div>
          <div className="font-mono text-sm text-ink-faint leading-6">{close}</div>
        </>
      )}
    </div>
  );
}

/** Root: parses the raw body, and the caller (PromptBodyView) handles the invalid-JSON case. */
export function JsonTreeView({ data }: { data: JsonValue }) {
  return (
    <div className="panel p-4 overflow-x-auto">
      <JsonTreeNode value={data} defaultCollapsed={false} />
    </div>
  );
}

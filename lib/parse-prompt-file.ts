import type { SourceFormat, TargetTool } from "@/types/database";

const TOOL_ALIASES: Record<string, TargetTool> = {
  claude: "claude",
  chatgpt: "chatgpt",
  gpt: "chatgpt",
  "chat gpt": "chatgpt",
  gemini: "gemini",
  midjourney: "midjourney",
  dalle: "dalle",
  "dall-e": "dalle",
  "dall·e": "dalle",
};

export interface ParsedPromptFile {
  title: string;
  targetTool: TargetTool;
  body: string;
  sourceFormat: SourceFormat;
}

/**
 * Parses the file shape used by this project's own seed-prompt template —
 * `# Title`, then `**Target tool:** X`, then the actual prompt in a fenced
 * code block — while still degrading gracefully for any other .md/.txt/.json
 * file that doesn't follow it (falls back to filename as title, "other" as
 * tool, and the whole file as the body).
 */
export function parsePromptFile(filename: string, content: string): ParsedPromptFile {
  const ext = filename.split(".").pop()?.toLowerCase();
  const sourceFormat: SourceFormat = ext === "json" ? "json" : ext === "md" ? "md" : "txt";

  const titleMatch = content.match(/^#\s+(.+)$/m);
  const toolMatch = content.match(/\*\*Target tool:\*\*\s*(.+)$/m);
  const fenceMatch = content.match(/```[^\n]*\n([\s\S]*?)```/);

  const title = titleMatch?.[1]?.trim() || filename.replace(/\.[^./]+$/, "");
  const toolRaw = toolMatch?.[1]?.trim().toLowerCase() ?? "";
  const targetTool = TOOL_ALIASES[toolRaw] ?? "other";
  const body = (fenceMatch?.[1] ?? content).trim();

  return { title, targetTool, body, sourceFormat };
}

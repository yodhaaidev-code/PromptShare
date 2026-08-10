import { bodyLengthError } from "@/lib/prompt-limits";
import type { SourceFormat, TargetTool } from "@/types/database";

export const VALID_TOOLS: readonly TargetTool[] = [
  "claude",
  "chatgpt",
  "gemini",
  "midjourney",
  "dalle",
  "other",
];
export const VALID_FORMATS: readonly SourceFormat[] = ["raw", "md", "json", "txt"];
export const MAX_TITLE_LENGTH = 200;

export interface PromptFieldsInput {
  title: unknown;
  body: unknown;
  targetTool: unknown;
  sourceFormat: unknown;
}

/**
 * Shared by /api/prompts/analyze and /api/prompts (write) — both re-validate
 * independently rather than trusting the other already did (defense in
 * depth; the write route in particular must never assume a client-supplied
 * payload matches what analyze actually approved without the token check in
 * lib/approval-token.ts on top of this).
 */
export function validatePromptFields(input: PromptFieldsInput): string | null {
  const { title, body, targetTool, sourceFormat } = input;

  if (typeof title !== "string" || title.trim().length === 0) {
    return "Title is required.";
  }
  if (title.length > MAX_TITLE_LENGTH) {
    return `Title is too long — max ${MAX_TITLE_LENGTH} characters.`;
  }
  if (typeof body !== "string") {
    return "Body is required.";
  }
  const lengthError = bodyLengthError(body);
  if (lengthError) return lengthError;

  if (typeof targetTool !== "string" || !VALID_TOOLS.includes(targetTool as TargetTool)) {
    return "Invalid target tool.";
  }
  if (typeof sourceFormat !== "string" || !VALID_FORMATS.includes(sourceFormat as SourceFormat)) {
    return "Invalid source format.";
  }

  if (sourceFormat === "json") {
    try {
      JSON.parse(body);
    } catch {
      return "File is labeled JSON but isn't valid JSON.";
    }
  }

  return null;
}

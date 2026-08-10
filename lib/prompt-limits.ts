/**
 * Deliberately NOT server-only, unlike lib/moderation.ts's blocklist —
 * these are plain numbers with no sensitive content, and the client
 * legitimately needs them for a character counter and a pre-upload file
 * size check, not just the server for validation.
 */
export const MAX_PROMPT_BODY_LENGTH = 20000;
export const MAX_UPLOAD_FILE_BYTES = 1_000_000; // ~1MB, per PROJECT_DATA_MODEL.md

export function bodyLengthError(body: string): string | null {
  if (body.length === 0) return "Prompt body can't be empty.";
  if (body.length > MAX_PROMPT_BODY_LENGTH) {
    return `Prompt body is ${body.length.toLocaleString()} characters — the limit is ${MAX_PROMPT_BODY_LENGTH.toLocaleString()}.`;
  }
  return null;
}

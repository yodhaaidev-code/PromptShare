import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, TargetTool } from "@/types/database";
import { verifyApprovalToken } from "@/lib/approval-token";
import { validatePromptFields } from "@/lib/prompt-validation";
import { setPromptTags } from "@/lib/tags";

interface WritePayload {
  title: unknown;
  body: unknown;
  targetTool: unknown;
  sourceFormat: unknown;
  suggestedLabels: unknown;
  chosenLabels: unknown;
  approvalToken: unknown;
  approvalExpiresAt: unknown;
}

interface ValidatedWrite {
  title: string;
  body: string;
  targetTool: TargetTool;
  sourceFormat: "raw" | "md" | "json" | "txt";
  chosenLabels: string[];
}

type HandlerResult = { status: number; body: Record<string, unknown> };

/**
 * The only thing standing between "poster typed arbitrary content" and
 * "this gets written to prompts": field shape validation, chosen labels
 * must be a subset of what was actually suggested, and the approval token
 * must match the exact (userId, content, suggestedLabels) tuple it was
 * issued for. See lib/approval-token.ts.
 */
function validateWrite(
  userId: string,
  payload: WritePayload,
): { ok: true; value: ValidatedWrite } | { ok: false; status: number; error: string } {
  const {
    title,
    body,
    targetTool,
    sourceFormat,
    suggestedLabels,
    chosenLabels,
    approvalToken,
    approvalExpiresAt,
  } = payload;

  const fieldError = validatePromptFields({ title, body, targetTool, sourceFormat });
  if (fieldError) return { ok: false, status: 400, error: fieldError };

  if (!Array.isArray(suggestedLabels) || !suggestedLabels.every((l) => typeof l === "string")) {
    return { ok: false, status: 400, error: "Invalid suggestedLabels." };
  }
  if (!Array.isArray(chosenLabels) || !chosenLabels.every((l) => typeof l === "string")) {
    return { ok: false, status: 400, error: "Invalid chosenLabels." };
  }
  const suggestedSet = new Set(suggestedLabels as string[]);
  if (!(chosenLabels as string[]).every((l) => suggestedSet.has(l))) {
    return {
      ok: false,
      status: 400,
      error: "Labels must be picked from the suggested set, not typed freely.",
    };
  }

  if (typeof approvalToken !== "string" || typeof approvalExpiresAt !== "number") {
    return { ok: false, status: 400, error: "Missing approval token." };
  }

  const validTitle = title as string;
  const validBody = body as string;
  const validTool = targetTool as TargetTool;

  const approved = verifyApprovalToken({
    userId,
    title: validTitle,
    body: validBody,
    targetTool: validTool,
    suggestedLabels: suggestedLabels as string[],
    token: approvalToken,
    expiresAt: approvalExpiresAt,
  });
  if (!approved) {
    return {
      ok: false,
      status: 403,
      error:
        "This content wasn't approved, changed since it was checked, or the approval expired — run the check again.",
    };
  }

  return {
    ok: true,
    value: {
      title: validTitle,
      body: validBody,
      targetTool: validTool,
      sourceFormat: sourceFormat as ValidatedWrite["sourceFormat"],
      chosenLabels: chosenLabels as string[],
    },
  };
}

export async function handleCreatePrompt(params: {
  userId: string;
  admin: SupabaseClient<Database>;
  payload: unknown;
}): Promise<HandlerResult> {
  const { userId, admin } = params;
  const payload = params.payload as WritePayload;

  const validated = validateWrite(userId, payload);
  if (!validated.ok) {
    return { status: validated.status, body: { error: validated.error } };
  }
  const { title, body, targetTool, sourceFormat, chosenLabels } = validated.value;

  const { data: prompt, error: insertError } = await admin
    .from("prompts")
    .insert({ user_id: userId, title, body, source_format: sourceFormat, target_tool: targetTool })
    .select("*")
    .single();

  if (insertError || !prompt) {
    console.error("handleCreatePrompt: insert failed", insertError);
    return { status: 500, body: { error: "Failed to publish." } };
  }

  try {
    await setPromptTags(admin, prompt.id, chosenLabels);
  } catch (err) {
    console.error("handleCreatePrompt: tag association failed", err);
  }

  return { status: 201, body: { prompt } };
}

export async function handleEditPrompt(params: {
  userId: string;
  admin: SupabaseClient<Database>;
  promptId: string;
  payload: unknown;
}): Promise<HandlerResult> {
  const { userId, admin, promptId } = params;
  const payload = params.payload as WritePayload;

  const validated = validateWrite(userId, payload);
  if (!validated.ok) {
    return { status: validated.status, body: { error: validated.error } };
  }
  // source_format isn't updatable on edit — a prompt's original
  // paste-vs-upload origin doesn't change just because its content does.
  const { title, body, targetTool, chosenLabels } = validated.value;

  const { data: existing, error: fetchError } = await admin
    .from("prompts")
    .select("id, user_id")
    .eq("id", promptId)
    .maybeSingle();

  if (fetchError || !existing) {
    return { status: 404, body: { error: "Prompt not found." } };
  }
  if (existing.user_id !== userId) {
    return { status: 403, body: { error: "You can only edit your own prompts." } };
  }

  const { data: prompt, error: updateError } = await admin
    .from("prompts")
    .update({ title, body, target_tool: targetTool, updated_at: new Date().toISOString() })
    .eq("id", existing.id)
    .select("*")
    .single();

  if (updateError || !prompt) {
    console.error("handleEditPrompt: update failed", updateError);
    return { status: 500, body: { error: "Failed to save changes." } };
  }

  try {
    await setPromptTags(admin, prompt.id, chosenLabels);
  } catch (err) {
    console.error("handleEditPrompt: tag association failed", err);
  }

  return { status: 200, body: { prompt } };
}

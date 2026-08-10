import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, TargetTool } from "@/types/database";
import { analyzePrompt, type AnthropicMessagesClient } from "@/lib/anthropic";
import { blocklistMatch } from "@/lib/moderation";
import { logModerationRejection } from "@/lib/moderation-log";
import { checkRateLimit } from "@/lib/rate-limit";
import { issueApprovalToken } from "@/lib/approval-token";
import { validatePromptFields } from "@/lib/prompt-validation";

/**
 * The actual logic of POST /api/prompts/analyze, extracted so it's
 * testable without Next.js's request-scoped runtime (`next/headers`'s
 * `cookies()` only works inside a real Next.js request lifecycle, which
 * Vitest can't provide). route.ts is a thin adapter around this — resist
 * the urge to put logic back in the route file where it can't be tested.
 */
export async function handleAnalyze(params: {
  userId: string;
  admin: SupabaseClient<Database>;
  payload: unknown;
  anthropicClient?: AnthropicMessagesClient;
}): Promise<{ status: number; body: Record<string, unknown> }> {
  const { userId, admin, payload, anthropicClient } = params;

  const { title, body, targetTool, sourceFormat } = (payload ?? {}) as Record<string, unknown>;

  const validationError = validatePromptFields({ title, body, targetTool, sourceFormat });
  if (validationError) {
    return { status: 400, body: { error: validationError } };
  }
  const validTitle = title as string;
  const validBody = body as string;
  const validTool = targetTool as TargetTool;

  const { allowed } = await checkRateLimit(admin, userId, "analyze");
  if (!allowed) {
    return { status: 429, body: { error: "Too many submissions — try again in a minute." } };
  }

  const blocklist = blocklistMatch(`${validTitle} ${validBody}`);
  if (blocklist.matched) {
    const reason = "This submission was flagged by an automated filter and can't be published.";
    await logModerationRejection(admin, {
      userId,
      title: validTitle,
      body: validBody,
      targetTool: validTool,
      verdict: "rejected_content",
      category: "sexual_minors",
      reason,
    });
    return { status: 422, body: { safe: false, verdict: "rejected_content", reason } };
  }

  try {
    const result = await analyzePrompt(
      { title: validTitle, body: validBody, targetTool: validTool },
      anthropicClient,
    );

    if (!result.safe) {
      await logModerationRejection(admin, {
        userId,
        title: validTitle,
        body: validBody,
        targetTool: validTool,
        verdict: "rejected_content",
        category: result.category!,
        reason: result.reason!,
      });
      return {
        status: 422,
        body: { safe: false, verdict: "rejected_content", reason: result.reason },
      };
    }

    const { token, expiresAt } = issueApprovalToken({
      userId,
      title: validTitle,
      body: validBody,
      targetTool: validTool,
      suggestedLabels: result.suggestedLabels,
    });

    return {
      status: 200,
      body: {
        safe: true,
        suggestedLabels: result.suggestedLabels,
        approvalToken: token,
        approvalExpiresAt: expiresAt,
      },
    };
  } catch (err) {
    const reason = "We couldn't verify this submission — please try again in a moment.";
    await logModerationRejection(admin, {
      userId,
      title: validTitle,
      body: validBody,
      targetTool: validTool,
      verdict: "rejected_check_error",
      category: "check_error",
      reason,
    });
    console.error("analyze handler: safety check failed", err);
    return { status: 503, body: { safe: false, verdict: "rejected_check_error", reason } };
  }
}

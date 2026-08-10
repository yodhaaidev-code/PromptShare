import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, ModerationCategory, ModerationVerdict, TargetTool } from "@/types/database";

/**
 * Writes a rejection to moderation_log via the service-role client. Content
 * is redacted for the sexual_minors category — matches the DB CHECK
 * constraint (an insert with content present for that category is rejected
 * by Postgres regardless, but redacting here means we're not even
 * attempting to send it over the wire). Load-bearing, not a shortcut to
 * remove later.
 */
export async function logModerationRejection(
  admin: SupabaseClient<Database>,
  params: {
    userId: string;
    title: string;
    body: string;
    targetTool: TargetTool;
    verdict: ModerationVerdict;
    category: ModerationCategory;
    reason: string;
  },
) {
  const redact = params.category === "sexual_minors";
  const { error } = await admin.from("moderation_log").insert({
    user_id: params.userId,
    target_tool: params.targetTool,
    verdict: params.verdict,
    category: params.category,
    reason: params.reason,
    submitted_title: redact ? null : params.title,
    submitted_body: redact ? null : params.body,
  });
  if (error) throw error;
}

import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

/**
 * Upserts each label into `tags` (creating it the first time it's
 * suggested) and returns their ids, in the same order as `labels`.
 * Service-role only — tags has no client write policy (SKILL.md §4/§5).
 */
export async function resolveTagIds(
  admin: SupabaseClient<Database>,
  labels: string[],
): Promise<string[]> {
  if (labels.length === 0) return [];

  const { data, error } = await admin
    .from("tags")
    .upsert(
      labels.map((label) => ({ label })),
      { onConflict: "label", ignoreDuplicates: false },
    )
    .select("id, label");

  if (error) throw error;

  // Preserve caller's order/dedupe rather than trusting the upsert's
  // return order to match input order.
  const byLabel = new Map(data.map((row) => [row.label, row.id]));
  return labels.map((label) => byLabel.get(label)).filter((id): id is string => Boolean(id));
}

/** Replaces a prompt's tag associations entirely — used by both create and edit. */
export async function setPromptTags(
  admin: SupabaseClient<Database>,
  promptId: string,
  labels: string[],
) {
  const tagIds = await resolveTagIds(admin, labels);

  const { error: deleteError } = await admin
    .from("prompt_tags")
    .delete()
    .eq("prompt_id", promptId);
  if (deleteError) throw deleteError;

  if (tagIds.length === 0) return;

  const { error: insertError } = await admin
    .from("prompt_tags")
    .insert(tagIds.map((tagId) => ({ prompt_id: promptId, tag_id: tagId })));
  if (insertError) throw insertError;
}

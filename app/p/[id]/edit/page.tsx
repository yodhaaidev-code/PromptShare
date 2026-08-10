import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { PromptComposer } from "@/components/post/prompt-composer";

/**
 * Dynamic route params are async in this Next.js version — always await
 * ctx.params (SKILL.md §10).
 */
export default async function EditPromptPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims.sub;

  if (!userId) {
    redirect("/");
  }

  const { data: prompt } = await supabase
    .from("prompts")
    .select("id, title, body, target_tool, source_format, user_id")
    .eq("id", id)
    .maybeSingle();

  if (!prompt) {
    notFound();
  }
  if (prompt.user_id !== userId) {
    redirect(`/p/${id}`);
  }

  return (
    <main className="min-h-screen flex flex-col items-center px-4 py-12">
      <div className="w-full max-w-xl">
        <h1 className="text-xl font-bold uppercase tracking-wide mb-1">Edit prompt</h1>
        <p className="text-sm text-ink-soft mb-8">
          Changes are checked again before they go live, same as a new post.
        </p>
        <PromptComposer
          existingPrompt={{
            id: prompt.id,
            title: prompt.title,
            body: prompt.body,
            targetTool: prompt.target_tool,
            sourceFormat: prompt.source_format,
          }}
        />
      </div>
    </main>
  );
}

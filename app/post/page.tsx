import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { PromptComposer } from "@/components/post/prompt-composer";

export default async function PostPage() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims.sub;

  if (!userId) {
    redirect("/");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("id")
    .eq("id", userId)
    .maybeSingle();

  if (!profile) {
    redirect("/auth/username");
  }

  return (
    <main className="min-h-screen flex flex-col items-center px-4 py-12">
      <div className="w-full max-w-xl">
        <h1 className="text-xl font-bold uppercase tracking-wide mb-1">Post a prompt</h1>
        <p className="text-sm text-ink-soft mb-8">
          Share a prompt that worked for you. It&apos;s checked automatically before it goes live.
        </p>
        <PromptComposer />
      </div>
    </main>
  );
}

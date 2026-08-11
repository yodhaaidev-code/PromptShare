import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { DownloadButton } from "@/components/prompt/download-button";
import { DeletePromptButton } from "@/components/prompt/delete-button";
import { RatingWidget } from "@/components/prompt/rating-widget";
import { PromptBodyView } from "@/components/prompt/prompt-body-view";

export default async function PromptDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();

  const { data: prompt } = await supabase
    .from("prompts")
    .select("*")
    .eq("id", id)
    .eq("status", "published")
    .maybeSingle();

  if (!prompt) {
    notFound();
  }

  const { data: claims } = await supabase.auth.getClaims();
  const viewerId = claims?.claims.sub;
  const isOwner = viewerId === prompt.user_id;

  const [{ data: poster }, { data: tagLinks }, { data: ratings }] = await Promise.all([
    supabase.from("profiles").select("username").eq("id", prompt.user_id).single(),
    supabase.from("prompt_tags").select("tags(label)").eq("prompt_id", prompt.id),
    supabase.from("ratings").select("value").eq("prompt_id", prompt.id),
  ]);

  const labels = (tagLinks ?? [])
    .map((t) => (t.tags as unknown as { label: string } | null)?.label)
    .filter((l): l is string => Boolean(l));

  const ratingCount = ratings?.length ?? 0;
  const avgRating =
    ratingCount > 0 ? (ratings!.reduce((sum, r) => sum + r.value, 0) / ratingCount).toFixed(1) : null;

  let viewerRating: number | null = null;
  if (viewerId && !isOwner) {
    const { data } = await supabase
      .from("ratings")
      .select("value")
      .eq("prompt_id", prompt.id)
      .eq("user_id", viewerId)
      .maybeSingle();
    viewerRating = data?.value ?? null;
  }

  return (
    <main className="min-h-screen flex flex-col items-center px-4 py-12">
      <div className="w-full max-w-2xl flex flex-col gap-6">
        <div>
          <div className="flex items-center justify-between gap-3">
            <h1 className="text-xl font-bold">{prompt.title}</h1>
            <span className="badge">{prompt.target_tool}</span>
          </div>
          <p className="text-sm text-ink-faint mt-1">
            by{" "}
            <Link href={`/u/${poster?.username}`} className="link">
              @{poster?.username}
            </Link>
          </p>
        </div>

        {labels.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {labels.map((label) => (
              <Link
                key={label}
                href={`/search?tag=${encodeURIComponent(label)}`}
                className="chip hover:border-accent/70 hover:text-accent"
              >
                {label}
              </Link>
            ))}
          </div>
        )}

        <PromptBodyView body={prompt.body} sourceFormat={prompt.source_format} />

        <div className="flex flex-wrap items-center gap-4 text-sm">
          <span className={avgRating ? "text-accent" : "text-ink-faint"}>
            {avgRating ? `★ ${avgRating} · ${ratingCount} ratings` : "No ratings yet"}
          </span>
          <span className="text-ink-faint">⬇ {prompt.download_count} downloads</span>
        </div>

        <RatingWidget
          promptId={prompt.id}
          isLoggedIn={Boolean(viewerId)}
          isOwner={isOwner}
          initialValue={viewerRating}
        />

        <div className="flex flex-wrap items-center gap-4">
          <DownloadButton
            prompt={{
              id: prompt.id,
              title: prompt.title,
              body: prompt.body,
              targetTool: prompt.target_tool,
              sourceFormat: prompt.source_format,
              labels,
            }}
          />
          <a href={`/api/qr/${prompt.id}`} target="_blank" rel="noreferrer" className="inline-block">
            {/* eslint-disable-next-line @next/next/no-img-element -- on-demand generated PNG, not an optimizable static asset */}
            <img
              src={`/api/qr/${prompt.id}`}
              alt="QR code linking to this prompt"
              width={72}
              height={72}
              className="panel p-1 hover:border-accent/70 transition-colors duration-150"
            />
          </a>
        </div>

        {isOwner && (
          <div className="flex gap-3 text-sm">
            <Link href={`/p/${prompt.id}/edit`} className="btn">
              Edit
            </Link>
            <DeletePromptButton promptId={prompt.id} />
          </div>
        )}
      </div>
    </main>
  );
}

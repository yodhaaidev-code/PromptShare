import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { SearchForm } from "@/components/search/search-form";

/**
 * searchParams is async in this Next.js version, same as route params —
 * always await it (SKILL.md §10).
 */
export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q : null;
  const tool = typeof params.tool === "string" ? params.tool : null;
  const tag = typeof params.tag === "string" ? params.tag : null;
  const sort = typeof params.sort === "string" ? params.sort : "relevance";

  const supabase = await createClient();
  const { data: results, error } = await supabase.rpc("search_prompts", {
    p_query: query,
    p_target_tool: tool,
    p_tag: tag,
    p_sort: sort,
  });

  return (
    <main className="min-h-screen flex flex-col items-center px-4 py-12">
      <div className="w-full max-w-2xl">
        <h1 className="text-xl font-bold uppercase tracking-wide mb-6">Search prompts</h1>
        <SearchForm />

        <div className="flex flex-col gap-3 mt-8">
          {error && <p className="text-sm text-danger">Something went wrong loading results.</p>}

          {!error && results?.length === 0 && (
            <p className="text-sm text-ink-faint">
              No results{query ? ` for "${query}"` : ""} — try removing a filter.
            </p>
          )}

          {results?.map((r) => (
            <Link key={r.id} href={`/p/${r.id}`} className="card p-4 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold">{r.title}</span>
                <span className="badge">{r.target_tool}</span>
              </div>
              <p className="text-sm text-ink-soft line-clamp-2">{r.body_preview}</p>
              <div className="flex gap-4 text-xs text-ink-faint">
                <span>
                  {r.rating_count > 0
                    ? `★ ${Number(r.avg_rating).toFixed(1)} · ${r.rating_count} ratings`
                    : "no ratings yet"}
                </span>
                <span>⬇ {r.download_count} downloads</span>
                <span>
                  by <span className="text-accent">@{r.poster_username}</span>
                </span>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </main>
  );
}

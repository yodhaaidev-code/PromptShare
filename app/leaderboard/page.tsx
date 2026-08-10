import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

export default async function LeaderboardPage() {
  const supabase = await createClient();
  const { data: rows, error } = await supabase.rpc("leaderboard", {});

  return (
    <main className="min-h-screen flex flex-col items-center px-4 py-12">
      <div className="w-full max-w-xl">
        <h1 className="text-xl font-bold uppercase tracking-wide mb-1">Leaderboard</h1>
        <p className="text-sm text-ink-soft mb-8">
          Ranked by avg rating × log(downloads + 1) × post count — rewards being good and
          prolific, not either alone.
        </p>

        {error && <p className="text-sm text-danger">Something went wrong loading rankings.</p>}
        {!error && rows?.length === 0 && (
          <p className="text-sm text-ink-faint">No one has posted a prompt yet.</p>
        )}

        <div className="flex flex-col gap-2">
          {rows?.map((row) => (
            <Link key={row.user_id} href={`/u/${row.username}`} className="card flex items-center justify-between gap-3 px-3 py-2">
              <span className="text-sm">
                <span className={row.rank <= 3 ? "text-accent font-bold" : "text-ink-faint"}>
                  #{row.rank}
                </span>{" "}
                @{row.username}
              </span>
              <span className="text-xs text-ink-faint">
                ★{Number(row.avg_rating).toFixed(1)} · {row.total_downloads}⬇ · {row.post_count} posts
              </span>
            </Link>
          ))}
        </div>
      </div>
    </main>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export default async function ProfilePage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;
  const supabase = await createClient();

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, username, created_at")
    .eq("username", username.toLowerCase())
    .maybeSingle();

  if (!profile) {
    notFound();
  }

  const [{ data: stats }, { data: prompts }] = await Promise.all([
    supabase.rpc("leaderboard", { p_user_id: profile.id }),
    supabase
      .from("prompts")
      .select("id, title, target_tool, download_count")
      .eq("user_id", profile.id)
      .eq("status", "published")
      .order("created_at", { ascending: false }),
  ]);

  const stat = stats?.[0] ?? null;
  const joined = new Date(profile.created_at).toLocaleDateString(undefined, {
    month: "short",
    year: "numeric",
  });

  return (
    <main className="min-h-screen flex flex-col items-center px-4 py-12">
      <div className="w-full max-w-xl flex flex-col gap-8">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 panel flex items-center justify-center text-lg text-accent">
            {profile.username.slice(0, 2).toUpperCase()}
          </div>
          <div>
            <p className="font-bold">@{profile.username}</p>
            <p className="text-xs text-ink-faint">Joined {joined}</p>
          </div>
        </div>

        <div className="flex flex-wrap gap-6 text-sm text-ink-soft">
          <span>{stat?.post_count ?? 0} posts</span>
          <span>⬇ {stat?.total_downloads ?? 0} total</span>
          <span>★{stat ? Number(stat.avg_rating).toFixed(1) : "—"} avg</span>
          {stat && (
            <Link href="/leaderboard" className="link">
              rank #{stat.rank} on leaderboard
            </Link>
          )}
        </div>

        <div>
          <p className="label mb-2">Posts</p>
          {prompts?.length === 0 && <p className="text-sm text-ink-faint">No prompts posted yet.</p>}
          <div className="flex flex-col gap-2">
            {prompts?.map((p) => (
              <Link key={p.id} href={`/p/${p.id}`} className="card flex items-center justify-between gap-3 px-3 py-2">
                <span className="text-sm">{p.title}</span>
                <span className="text-xs text-ink-faint">
                  {p.target_tool} · ⬇ {p.download_count}
                </span>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}

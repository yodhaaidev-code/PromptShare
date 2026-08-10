import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAdminEmail } from "@/lib/admin";

/**
 * The only admin tooling in V1 — read-only, gated by a single env var
 * check against the session email, no roles table (SKILL.md §6,
 * PROJECT_TECHNICAL_ARCHITECTURE.md §3). `moderation_log` has no client
 * SELECT policy or GRANT at all, so this page is the only way to read it,
 * and only via the service-role client after the check below passes.
 */
export default async function AdminModerationPage() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const email = claims?.claims.email;

  if (!isAdminEmail(email, process.env.ADMIN_EMAIL)) {
    redirect("/");
  }

  const admin = createAdminClient();
  const { data: rejections, error } = await admin
    .from("moderation_log")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);

  return (
    <main className="min-h-screen flex flex-col items-center px-4 py-12">
      <div className="w-full max-w-3xl">
        <h1 className="text-xl font-bold uppercase tracking-wide mb-1">Moderation log</h1>
        <p className="text-sm text-ink-soft mb-8">
          Recent rejections — read-only, no manual override. Content is withheld for the
          zero-tolerance category by design.
        </p>

        {error && <p className="text-sm text-danger">Failed to load the log.</p>}
        {!error && rejections?.length === 0 && (
          <p className="text-sm text-ink-faint">No rejections yet.</p>
        )}

        <div className="flex flex-col gap-2">
          {rejections?.map((r) => (
            <div key={r.id} className="panel p-3 text-sm flex flex-col gap-1">
              <div className="flex items-center justify-between gap-3 text-xs">
                <span className="text-accent font-bold">{r.category}</span>
                <span className="text-ink-faint">{new Date(r.created_at).toLocaleString()}</span>
              </div>
              <p className="text-ink-soft">{r.reason}</p>
              {r.submitted_title !== null ? (
                <p className="text-xs text-ink-faint">“{r.submitted_title}”</p>
              ) : (
                <p className="text-xs text-ink-faint italic">content withheld (zero-tolerance category)</p>
              )}
              <p className="text-xs text-ink-faint">user: {r.user_id}</p>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}

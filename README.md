# PromptShare

A free, prompt-sharing platform — post proven prompts, search and download others', rate what worked. See `../InitialIdeasDiscussion/` for the full product/architecture rationale; this file is the practical "how to run it" reference.

## Stack

Next.js (App Router, TypeScript) · Supabase (Postgres + Auth) · pnpm · Anthropic API (one call per submission) · `qrcode` · GitHub Actions (backup cron only). Locked — see `.claude/skills/promptShare-engineering/SKILL.md` before adding anything to this list.

## Local development

Requires [Docker](https://www.docker.com/) (for the local Supabase stack) and the [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started) (`brew install supabase/tap/supabase`).

```bash
pnpm install
supabase start          # starts local Postgres + Auth + Storage in Docker
cp .env.example .env.local
```

`supabase start` prints an `ANON_KEY` and `SERVICE_ROLE_KEY` — put those (and `http://127.0.0.1:54321` as the URL) into `.env.local`. `ANTHROPIC_API_KEY` can stay a placeholder locally; nothing in local dev calls the real Anthropic API (tests mock it — see below). Generate `PROMPT_APPROVAL_SECRET` with `openssl rand -hex 32`.

```bash
pnpm dev
```

Or use `bin/start.sh` / `bin/stop.sh` to start/stop both the local Supabase stack and the dev server (backgrounded) together — handy when you just want the app up without babysitting a terminal:

```bash
bin/start.sh   # supabase start + pnpm dev, backgrounded — prints the URL
bin/stop.sh    # stops the dev server and supabase stop
```

## Testing

Two lanes, deliberately separate — see `vitest.config.mts` / `vitest.integration.config.mts`:

```bash
pnpm test              # unit + component — pure functions, mocked Supabase/Anthropic, fast
pnpm test:integration  # real queries against the local Supabase stack — requires `supabase start`
pnpm test:all           # both
pnpm typecheck
pnpm lint
```

If you change `supabase/migrations/0001_init.sql`, run `supabase db reset` before re-running the integration suite — it re-applies migrations from scratch.

## Deployment

None of this can be done on your behalf without your accounts — these are the steps to do it yourself.

1. **Create a Supabase project** at [supabase.com](https://supabase.com). In the SQL editor, run `supabase/migrations/0001_init.sql` against it (or `supabase link` + `supabase db push` from the CLI).
2. **Create OAuth apps** for Google and GitHub, and configure both as providers in Supabase Auth → Providers, with the redirect URL Supabase gives you.
3. **Get an Anthropic API key** at [console.anthropic.com](https://console.anthropic.com) — set a monthly spend limit there as a cost safety net (§7 of the architecture doc).
4. **Push this repo to GitHub.** `.gitignore` already excludes `.env.local`; never commit real secrets.
5. **Deploy to Vercel**, importing the GitHub repo. Once connected, every push to `main` auto-deploys — no manual `vercel deploy` needed. Vercel Hobby is free but scoped to personal/non-commercial use — see the architecture doc if that ever changes. Add these environment variables in Vercel's project settings:
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (Supabase project settings → API)
   - `SUPABASE_SERVICE_ROLE_KEY` (same page — keep this one secret)
   - `ANTHROPIC_API_KEY`
   - `ADMIN_EMAIL` — the email of whichever OAuth-signed-in account should see `/admin/moderation`
   - `PROMPT_APPROVAL_SECRET` — generate a fresh one for production, don't reuse the local dev value
6. **Wire up the domain** in Vercel's domain settings once deployed.
7. **Enable the backup cron**: add a `SUPABASE_DB_URL` repo secret in GitHub (Settings → Secrets and variables → Actions) — the direct Postgres connection string from Supabase project settings → Database. `.github/workflows/backup.yml` runs daily and needs nothing else.

### A free-tier gotcha worth knowing

Supabase's free-tier database pauses after a period of inactivity and wakes on the next request (with a short delay) — this is normal, not an outage. If the site feels slow on the very first request after a quiet stretch, that's why.

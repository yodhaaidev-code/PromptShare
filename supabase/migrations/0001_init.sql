-- PromptShare — initial schema + RLS
-- Source of truth for this schema: InitialIdeasDiscussion/PROJECT_DATA_MODEL.md
-- If they ever diverge, THIS FILE is what's actually running — keep both in
-- sync, but this one wins.
--
-- IMPORTANT — GRANTs are not optional here. Verified by running this
-- migration against a real local instance (`supabase start`) and querying
-- via the REST API: this Supabase version does NOT auto-expose new tables
-- to `anon`/`authenticated` the way older projects did (config.toml calls
-- this out explicitly as "the new cloud default"). Postgres denies access
-- at the GRANT level before RLS is even evaluated — a table with perfect
-- RLS policies and no GRANT is still completely unreachable via the API.
-- Every table below gets an explicit GRANT matching what its RLS policies
-- already intend; RLS still does the row-level narrowing on top.
--
-- This also caught a second, more important mistake, found the same way
-- (real queries against the local instance, not assumption): `service_role`
-- having BYPASSRLS does NOT mean it has implicit table GRANTs. BYPASSRLS
-- only skips row-level policies — the base SQL privilege (can this role
-- even run INSERT/SELECT on this table at all) is a separate, orthogonal
-- mechanism, and service_role needs it granted explicitly just like any
-- other role. Without this, the write route's service-role client — the
-- one thing this entire architecture's security model depends on being
-- able to write `prompts` — would fail in production exactly like it did
-- here in testing. See the blanket GRANT at the bottom of this file.

create extension if not exists pgcrypto;

-- =========================================================================
-- profiles
-- =========================================================================
-- No trigger auto-creates this row on signup: the user journey requires
-- choosing a username BEFORE anything else works, so the row simply doesn't
-- exist until that form is submitted. See PROJECT_SCOPE_AND_USER_JOURNEY.md
-- §3.3.

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (
    username = lower(username)
    and username ~ '^[a-z0-9_]{3,20}$'
    and username not in (
      'admin','administrator','api','support','root','moderator','mod',
      'system','null','undefined','staff','official','help','security',
      'about','contact','promptshare','settings','login','signup','logout',
      'auth','you','me','www'
    )
  ),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "profiles are publicly readable"
  on public.profiles for select
  using (true);

create policy "a user can create their own profile once"
  on public.profiles for insert
  with check (auth.uid() = id);

grant select on public.profiles to anon, authenticated;
grant insert on public.profiles to authenticated;

-- Deliberately no UPDATE/DELETE policy: username is immutable once chosen.
-- Not explicitly decided in the planning docs — chosen during implementation
-- to keep /u/[username] links stable and avoid re-running the uniqueness +
-- blocklist check on every edit. Revisit if the user wants renames later.

-- =========================================================================
-- prompts
-- =========================================================================

create table public.prompts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  body text not null check (char_length(body) <= 20000),
  source_format text not null check (source_format in ('raw','md','json','txt')),
  target_tool text not null check (target_tool in ('claude','chatgpt','gemini','midjourney','dalle','other')),
  status text not null default 'published' check (status = 'published'),
  download_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.prompts enable row level security;

create policy "published prompts are publicly readable"
  on public.prompts for select
  using (status = 'published');

-- Deliberately NO insert/update policy for the authenticated role — not a
-- stricter one, none. Content can only be created or edited via the
-- service-role key from the Vercel write route, after /api/prompts/analyze
-- has already approved it. See PROJECT_TECHNICAL_ARCHITECTURE.md §2.
-- This is the single most important policy (or absence of one) in this file.

create policy "owners can delete their own prompts"
  on public.prompts for delete
  using (auth.uid() = user_id);

grant select on public.prompts to anon, authenticated;
grant delete on public.prompts to authenticated;

-- No insert/update GRANT either — belt and suspenders alongside the
-- missing RLS policy above. Even a role with a valid session cannot reach
-- the statement type at all, let alone a specific row.

-- download_count is a counter, not content — it doesn't need the safety
-- check, and downloads must stay anonymous-friendly with no server hop
-- (PROJECT_TECHNICAL_ARCHITECTURE.md §6, shape A). A blanket UPDATE policy
-- would be too broad (it would also permit editing title/body), so this is
-- a narrow SECURITY DEFINER function instead — the RLS-compatible way to
-- allow one specific, safe mutation without opening the table up generally.
-- This function did not exist in the original planning docs; added here to
-- close a real gap found while writing this migration.

create or replace function public.increment_download_count(p_prompt_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.prompts
  set download_count = download_count + 1
  where id = p_prompt_id and status = 'published';
end;
$$;

grant execute on function public.increment_download_count(uuid) to anon, authenticated;

-- =========================================================================
-- tags / prompt_tags
-- =========================================================================

create table public.tags (
  id uuid primary key default gen_random_uuid(),
  label text not null unique
);

alter table public.tags enable row level security;

create policy "tags are publicly readable"
  on public.tags for select
  using (true);

grant select on public.tags to anon, authenticated;

-- No client write policy — tags are created server-side (service-role) the
-- first time a label is suggested, alongside the prompt write.

create table public.prompt_tags (
  prompt_id uuid not null references public.prompts(id) on delete cascade,
  tag_id uuid not null references public.tags(id) on delete cascade,
  primary key (prompt_id, tag_id)
);

alter table public.prompt_tags enable row level security;

create policy "prompt_tags are publicly readable"
  on public.prompt_tags for select
  using (true);

grant select on public.prompt_tags to anon, authenticated;

-- No client write policy — follows prompts, server-route-only.

-- =========================================================================
-- ratings
-- =========================================================================

create table public.ratings (
  id uuid primary key default gen_random_uuid(),
  prompt_id uuid not null references public.prompts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  value integer not null check (value between 1 and 5),
  created_at timestamptz not null default now(),
  unique (prompt_id, user_id)
);

alter table public.ratings enable row level security;

create policy "ratings are publicly readable"
  on public.ratings for select
  using (true);

-- Self-rating is blocked here, at the database, not only hidden in the UI.

create policy "users can rate prompts they do not own"
  on public.ratings for insert
  with check (
    auth.uid() = user_id
    and auth.uid() <> (select user_id from public.prompts where id = prompt_id)
  );

create policy "users can change their own rating"
  on public.ratings for update
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and auth.uid() <> (select user_id from public.prompts where id = prompt_id)
  );

create policy "users can remove their own rating"
  on public.ratings for delete
  using (auth.uid() = user_id);

grant select on public.ratings to anon, authenticated;
grant insert, update, delete on public.ratings to authenticated;

-- =========================================================================
-- moderation_log
-- =========================================================================

create table public.moderation_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  submitted_title text,
  submitted_body text,
  target_tool text not null check (target_tool in ('claude','chatgpt','gemini','midjourney','dalle','other')),
  verdict text not null check (verdict in ('rejected_content','rejected_check_error')),
  category text not null check (category in (
    'illegal_dangerous','sexual_minors','hate_bias','security_injection',
    'compliance','vulgar','check_error'
  )),
  reason text not null,
  created_at timestamptz not null default now(),
  -- Load-bearing, not a simplification target: content is never retained
  -- for the zero-tolerance category, only metadata. See
  -- PROJECT_TECHNICAL_ARCHITECTURE.md §3.
  constraint sexual_minors_content_redacted check (
    category <> 'sexual_minors' or (submitted_title is null and submitted_body is null)
  )
);

alter table public.moderation_log enable row level security;

-- No client policy AND no GRANT for anon/authenticated, in either
-- direction — that alone already makes the table unreachable by them; RLS
-- (bypassed by service_role) is the second layer under it. INSERT only
-- from /api/prompts/analyze (service-role, on rejection). SELECT only from
-- /admin/moderation (service-role, ADMIN_EMAIL-gated). service_role's own
-- access comes from the blanket GRANT at the end of this file, not from
-- anything here.

-- =========================================================================
-- rate_limits
-- =========================================================================
-- Backs the Postgres-table rate limiter (SKILL.md §6) — no Redis/Upstash.
-- Not yet consumed by any route in this migration's companion code (that
-- lands with Epic 2's /api/prompts/analyze), but the schema is foundational
-- per the Phase 0 build sequence in PROJECT_ROADMAP.md.

create table public.rate_limits (
  user_id uuid not null references public.profiles(id) on delete cascade,
  action text not null,
  window_start timestamptz not null,
  count integer not null default 1,
  primary key (user_id, action, window_start)
);

alter table public.rate_limits enable row level security;

-- No client policy and no GRANT for anon/authenticated — service-role
-- only, read/written from within rate-limited server routes. Same
-- reasoning as moderation_log above; service_role's access comes from the
-- blanket GRANT at the end of this file.

-- Atomic check-and-increment, avoiding the race condition a plain
-- select-then-update from application code would have under concurrent
-- requests. Deliberately NOT granted to anon/authenticated: it takes
-- p_user_id as a bare argument with no auth.uid() check, so a client-side
-- caller could pass someone else's id and burn through their rate-limit
-- budget as a denial-of-service. Only /api/prompts/analyze (service-role)
-- calls this, which is also the only place a user's own id is trustworthy
-- to use for it.
create or replace function public.check_rate_limit(
  p_user_id uuid,
  p_action text,
  p_window_start timestamptz,
  p_limit integer
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  current_count integer;
begin
  insert into public.rate_limits (user_id, action, window_start, count)
  values (p_user_id, p_action, p_window_start, 1)
  on conflict (user_id, action, window_start)
  do update set count = public.rate_limits.count + 1
  returning count into current_count;

  return current_count <= p_limit;
end;
$$;

-- No cleanup job for old rate_limits rows yet — minor housekeeping gap,
-- deliberately deferred. If it ever matters, a TTL delete can piggyback on
-- the existing GitHub Actions backup cron rather than needing a new
-- service.

-- =========================================================================
-- search
-- =========================================================================
-- Postgres full-text search per PROJECT_TECHNICAL_ARCHITECTURE.md §5 — a
-- generated tsvector column plus a GIN index, no separate search service.

alter table public.prompts
  add column search_vector tsvector
  generated always as (
    setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(body, '')), 'B')
  ) stored;

create index prompts_search_idx on public.prompts using gin (search_vector);
create index prompts_target_tool_idx on public.prompts (target_tool) where status = 'published';

-- =========================================================================
-- service_role — blanket grant
-- =========================================================================
-- service_role is the most trusted identity in this system by design (it's
-- what the Vercel write route and the admin view authenticate as) — it
-- already bypasses RLS. What it was missing, found via local integration
-- testing, is the separate base GRANT every role needs regardless of
-- BYPASSRLS. Granting it broadly here (rather than table-by-table) matches
-- what Supabase Cloud configures automatically for hosted projects; a
-- self-managed migration has to do it explicitly. Also covers any table
-- added later without needing to remember to grant service_role again.

grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant all on all routines in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
alter default privileges in schema public grant all on routines to service_role;

-- =========================================================================
-- search_prompts — Epic 3 (Discovery & Search)
-- =========================================================================
-- Rating aggregation and full-text relevance ranking (ts_rank_cd) aren't
-- expressible through the Supabase JS query builder's fluent API, so this
-- is a single SQL function rather than assembled client-side. `security
-- invoker`, not `definer` — unlike the write-path functions above, this
-- only reads data every relevant table already grants SELECT on publicly;
-- there is no privilege elevation to justify here, so it doesn't get any.
--
-- p_sort: 'relevance' (default -- falls back to newest-first when there's
-- no text query to rank against), 'rating', 'downloads', 'newest'.

create or replace function public.search_prompts(
  p_query text default null,
  p_target_tool text default null,
  p_tag text default null,
  p_sort text default 'relevance',
  p_limit int default 20,
  p_offset int default 0
)
returns table (
  id uuid,
  title text,
  body_preview text,
  target_tool text,
  download_count integer,
  created_at timestamptz,
  poster_username text,
  avg_rating numeric,
  rating_count bigint,
  labels text[]
)
language plpgsql
stable
security invoker
set search_path = public
as $$
begin
  return query
  select
    p.id,
    p.title,
    left(p.body, 240) as body_preview,
    p.target_tool,
    p.download_count,
    p.created_at,
    pr.username as poster_username,
    coalesce(avg(r.value), 0)::numeric(3,2) as avg_rating,
    count(r.id) as rating_count,
    (
      select array_agg(t.label order by t.label)
      from public.prompt_tags pt
      join public.tags t on t.id = pt.tag_id
      where pt.prompt_id = p.id
    ) as labels
  from public.prompts p
  join public.profiles pr on pr.id = p.user_id
  left join public.ratings r on r.prompt_id = p.id
  where p.status = 'published'
    and (p_target_tool is null or p.target_tool = p_target_tool)
    and (
      p_query is null or p_query = ''
      or p.search_vector @@ websearch_to_tsquery('english', p_query)
    )
    and (
      p_tag is null or exists (
        select 1 from public.prompt_tags pt2
        join public.tags t2 on t2.id = pt2.tag_id
        where pt2.prompt_id = p.id and t2.label = p_tag
      )
    )
  group by p.id, pr.username
  order by
    case when p_sort = 'relevance' and p_query is not null and p_query <> '' then
      ts_rank_cd(p.search_vector, websearch_to_tsquery('english', p_query))
    end desc nulls last,
    case when p_sort = 'rating' then coalesce(avg(r.value), 0) end desc nulls last,
    case when p_sort = 'downloads' then p.download_count end desc nulls last,
    case when p_sort = 'newest'
      or (p_sort = 'relevance' and (p_query is null or p_query = ''))
    then p.created_at end desc nulls last
  limit greatest(p_limit, 0)
  offset greatest(p_offset, 0);
end;
$$;

grant execute on function public.search_prompts(text, text, text, text, int, int) to anon, authenticated;

-- =========================================================================
-- leaderboard — Epic 6 (Leaderboard & Profile)
-- =========================================================================
-- Score formula per PROJECT_ROADMAP.md / PROJECT_SCOPE_AND_USER_JOURNEY.md:
-- avg_rating x log(downloads + 1) x post_count -- rewards being good AND
-- prolific, not either alone. No cached/materialized table (yet) per
-- PROJECT_TECHNICAL_ARCHITECTURE.md's anti-scope table -- computed live.
--
-- Serves two callers with one function: the leaderboard page calls it with
-- p_user_id = null for the full ranked list; the profile page calls it
-- with a specific p_user_id to get just that poster's stats. `rank` is
-- always computed over the FULL population first (in the `ranked` CTE),
-- then filtered -- so a profile page's rank is correct even though it only
-- gets one row back, not an artifact of filtering-then-ranking.
--
-- A user with zero published prompts never appears (INNER JOIN prompts) --
-- there's no score to show for someone who hasn't posted.

create or replace function public.leaderboard(
  p_limit int default 50,
  p_offset int default 0,
  p_user_id uuid default null
)
returns table (
  user_id uuid,
  username text,
  post_count bigint,
  total_downloads bigint,
  avg_rating numeric,
  score numeric,
  rank bigint
)
language sql
stable
security invoker
set search_path = public
as $$
  with scored as (
    select
      pr.id as user_id,
      pr.username,
      count(distinct p.id) as post_count,
      coalesce(sum(p.download_count), 0) as total_downloads,
      coalesce(avg(r.value), 0)::numeric(3,2) as avg_rating,
      (
        coalesce(avg(r.value), 0)
        * ln(coalesce(sum(p.download_count), 0) + 1)
        * count(distinct p.id)
      )::numeric(10,4) as score
    from public.profiles pr
    join public.prompts p on p.user_id = pr.id and p.status = 'published'
    left join public.ratings r on r.prompt_id = p.id
    group by pr.id, pr.username
  ),
  ranked as (
    select scored.*, row_number() over (order by score desc) as rank
    from scored
  )
  select * from ranked
  where p_user_id is null or user_id = p_user_id
  order by rank
  limit greatest(p_limit, 0)
  offset greatest(p_offset, 0);
$$;

grant execute on function public.leaderboard(int, int, uuid) to anon, authenticated;

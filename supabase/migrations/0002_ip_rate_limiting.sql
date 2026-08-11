-- IP-based rate limiting — guardrail against flooding public/anonymous
-- routes (search, prompt pages, downloads, the QR endpoint) with a high
-- volume of requests. Deliberately separate from `rate_limits` rather than
-- generalizing it: that table's PK is a real `profiles(id)` FK for a signed-
-- in user; an IP address isn't a user and has no profile row, so bolting it
-- onto the same table would mean loosening a real foreign-key guarantee for
-- every existing row. A parallel table keyed by inet is simpler and doesn't
-- touch anything already working.
--
-- Same "no extra services" reasoning as the original rate limiter — this is
-- proxy.ts (which already runs on every request) calling a Postgres
-- function, not a new piece of infrastructure.

create table public.ip_rate_limits (
  ip inet not null,
  action text not null,
  window_start timestamptz not null,
  count integer not null default 1,
  primary key (ip, action, window_start)
);

alter table public.ip_rate_limits enable row level security;

-- No client policy and no GRANT for anon/authenticated — service-role only,
-- called from proxy.ts before a request is ever handled. Same reasoning as
-- check_rate_limit below: granting this to anon/authenticated would let any
-- caller pass an arbitrary IP and burn through someone else's budget, since
-- the argument isn't derived from anything server-verified at that point.

-- Atomic check-and-increment — identical shape to check_rate_limit, see that
-- function's comment in 0001_init.sql for why this needs to be atomic
-- (concurrent requests from the same IP racing a select-then-update).
create or replace function public.check_ip_rate_limit(
  p_ip inet,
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
  insert into public.ip_rate_limits (ip, action, window_start, count)
  values (p_ip, p_action, p_window_start, 1)
  on conflict (ip, action, window_start)
  do update set count = public.ip_rate_limits.count + 1
  returning count into current_count;

  return current_count <= p_limit;
end;
$$;

grant all on public.ip_rate_limits to service_role;
grant execute on function public.check_ip_rate_limit(inet, text, timestamptz, int) to service_role;

-- IMPORTANT — Postgres grants EXECUTE on a new function to PUBLIC by
-- default, unless explicitly revoked. The grant above alone does NOT
-- restrict this to service_role; anyone (anon included) could still call it
-- directly via RPC without this revoke. Confirmed live against the local
-- stack while building this migration: an anon client calling this function
-- with no revoke in place succeeded past the permission layer entirely.
revoke execute on function public.check_ip_rate_limit(inet, text, timestamptz, int) from public;

-- Same gap existed for check_rate_limit since 0001_init.sql — its comment
-- says "Deliberately NOT granted to anon/authenticated," which was the
-- right intent, but no grant was never explicitly revoked either, so the
-- PUBLIC default silently left it callable anyway. Confirmed live: an anon
-- client could call it with an arbitrary p_user_id (it only fails if that
-- id has no matching profiles row, via the FK constraint — a real user's id
-- would succeed, letting anyone burn through a targeted user's rate-limit
-- budget). Fixing it here rather than leaving it for later since this
-- migration is already touching rate-limiting security.
revoke execute on function public.check_rate_limit(uuid, text, timestamptz, integer) from public;

-- No cleanup job for old rows, same deliberate deferral as rate_limits —
-- see that table's comment in 0001_init.sql.

-- Run once in the Supabase SQL editor. Makes the feedback and inbox sign-in limits hold across server instances. Safe to run again.

-- One row per counter, removed once its window has passed.
create table if not exists public.rate_limits (
  -- What is counted, and a keyed hash of the address. Never the address itself.
  key text primary key check (char_length(key) <= 100),
  hits int not null,
  resets_at timestamptz not null
);

-- Row level security on with no policies: only the server's secret key can read or write.
alter table public.rate_limits enable row level security;

create index if not exists rate_limits_resets_at on public.rate_limits (resets_at);

-- Adds p_add to a counter and returns the new count. A window starts at the first count and lasts p_seconds.
create or replace function public.count_rate_limit(p_key text, p_seconds int, p_add int) returns int language sql set search_path = '' as $$
  delete from public.rate_limits where resets_at <= now();
  insert into public.rate_limits as r (key, hits, resets_at)
  values (p_key, greatest(p_add, 0), now() + make_interval(secs => p_seconds))
  on conflict (key) do update set hits = greatest(r.hits + p_add, 0)
  returning hits;
$$;

-- Supabase lets the public call new functions by default. Only the server may use this one.
revoke all on function public.count_rate_limit(text, int, int) from public, anon, authenticated;
grant execute on function public.count_rate_limit(text, int, int) to service_role;

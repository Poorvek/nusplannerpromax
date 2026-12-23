-- Run once in the Supabase SQL editor. Sets up anonymous visit counts for the private inbox. Safe to run again.

-- One row per visit. A visit ends after 30 minutes without activity.
create table if not exists public.visits (
  id uuid primary key,
  -- Random id kept in a cookie. Not linked to a name, email or IP address.
  visitor uuid not null,
  started_at timestamptz not null default now(),
  source text not null default 'Direct or unknown' check (char_length(source) <= 60),
  device text not null check (device in ('phone', 'computer')),
  pages text[] not null default '{}',
  -- Furthest step of first-run setup: 1 to 5, then 6 once the plan is made. Null when setup was not opened.
  setup_step smallint check (setup_step between 1 and 6),
  has_plan boolean not null default false,
  faculty text check (char_length(faculty) <= 20)
);

-- Row level security on with no policies: only the server's secret key can read or write.
alter table public.visits enable row level security;

create index if not exists visits_started_at on public.visits (started_at);
create index if not exists visits_visitor on public.visits (visitor, started_at);

-- Starts a visit, or adds to one that is already open.
create or replace function public.record_visit(
  p_id uuid, p_visitor uuid, p_source text, p_device text, p_page text, p_setup_step int, p_has_plan boolean, p_faculty text
) returns void language sql set search_path = '' as $$
  insert into public.visits as v (id, visitor, source, device, pages, setup_step, has_plan, faculty)
  values (p_id, p_visitor, p_source, p_device, case when p_page is null then '{}'::text[] else array[p_page] end, p_setup_step, p_has_plan, p_faculty)
  on conflict (id) do update set
    pages = case when p_page is null or p_page = any (v.pages) then v.pages else v.pages || p_page end,
    setup_step = greatest(v.setup_step, excluded.setup_step),
    has_plan = v.has_plan or excluded.has_plan,
    faculty = coalesce(excluded.faculty, v.faculty)
  where v.visitor = excluded.visitor;
$$;

-- Everything the Analytics tab shows, for the last p_days days including today, in Singapore time.
create or replace function public.visit_stats(p_days int) returns jsonb language sql stable set search_path = '' as $$
  with
  today as (select (now() at time zone 'Asia/Singapore')::date as d),
  v as (
    select *,
      (started_at at time zone 'Asia/Singapore')::date as day,
      row_number() over (partition by visitor order by started_at, id) = 1 as first
    from public.visits
  ),
  cur as (select v.* from v, today where day > d - p_days and day <= d),
  prev as (select v.* from v, today where day > d - 2 * p_days and day <= d - p_days),
  -- Someone who already had a plan when counting started is not new.
  fresh as (select * from cur where first and (setup_step is not null or not has_plan)),
  reached as (select visitor, max(setup_step) as step from cur where setup_step is not null group by visitor),
  planners as (select distinct on (visitor) visitor, faculty from cur where has_plan order by visitor, started_at desc),
  made as (select visitor, min(day) as day from cur, today where setup_step = 6 and day <= d - 7 group by visitor)
  select jsonb_build_object(
    'days', p_days,
    'since', (select min(day) from v),
    'now', (select jsonb_build_object('visits', count(*), 'visitors', count(distinct visitor),
      'new', (select count(*) from fresh), 'plans', count(distinct visitor) filter (where setup_step = 6)) from cur),
    'before', (select jsonb_build_object('visits', count(*), 'visitors', count(distinct visitor),
      'new', count(*) filter (where first and (setup_step is not null or not has_plan)),
      'plans', count(distinct visitor) filter (where setup_step = 6)) from prev),
    'daily', (select jsonb_agg(jsonb_build_object('day', x.day, 'visits', x.visits, 'visitors', x.visitors) order by x.day) from (
      select s.day::date as day, count(cur.id) as visits, count(distinct cur.visitor) as visitors
      from today cross join lateral generate_series((d - p_days + 1)::timestamp, d::timestamp, interval '1 day') as s(day)
      left join cur on cur.day = s.day::date group by s.day) x),
    'active', (select jsonb_build_object(
      'day', count(distinct visitor) filter (where day = d),
      'week', count(distinct visitor) filter (where day > d - 7),
      'month', count(distinct visitor)) from v, today where has_plan and day > d - 30 and day <= d),
    'returned', (select jsonb_build_object('of', count(*), 'back', count(*) filter (where exists (
      select 1 from v where v.visitor = made.visitor and v.day > made.day and v.day <= made.day + 7))) from made),
    'setup', (select jsonb_agg((select count(*) from reached where step >= n) order by n) from generate_series(1, 6) as n),
    'planners', (select count(*) from planners),
    'pages', (select coalesce(jsonb_object_agg(page, n), '{}'::jsonb) from (
      select page, count(distinct visitor) as n from cur, unnest(pages) as page where has_plan group by page) x),
    'sources', (select coalesce(jsonb_object_agg(source, n), '{}'::jsonb) from (select source, count(*) as n from fresh group by source) x),
    'devices', (select coalesce(jsonb_object_agg(device, n), '{}'::jsonb) from (select device, count(distinct visitor) as n from cur group by device) x),
    'faculties', (select coalesce(jsonb_object_agg(coalesce(faculty, 'other'), n), '{}'::jsonb) from (select faculty, count(*) as n from planners group by faculty) x)
  );
$$;

-- Supabase lets the public call new functions by default. Only the server may use these.
revoke all on function public.record_visit(uuid, uuid, text, text, text, int, boolean, text) from public, anon, authenticated;
revoke all on function public.visit_stats(int) from public, anon, authenticated;
grant execute on function public.record_visit(uuid, uuid, text, text, text, int, boolean, text) to service_role;
grant execute on function public.visit_stats(int) to service_role;

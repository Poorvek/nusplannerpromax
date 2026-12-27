-- Run once in the Supabase SQL editor. Sets up storage for in-app feedback.

create table if not exists public.feedback (
  id uuid primary key,
  created_at timestamptz not null default now(),
  type text not null check (type in ('bug', 'idea', 'data', 'other')),
  message text not null check (char_length(message) between 1 and 4000),
  email text,
  -- App version, page, browser, screen size, degree and intake.
  -- Server-only tracking_hash, admin-authored resolution_note and resolution_revision also live here.
  context jsonb not null default '{}'::jsonb,
  -- The plan without grades, in share-link form. Open https://nusplannerpromax.vercel.app/share#<plan_code> to view it.
  plan_code text,
  -- File name in the feedback-screenshots bucket.
  screenshot_path text,
  status text not null default 'new' check (status in ('new', 'seen', 'done'))
);

-- Row level security on with no policies: only the server's secret key can read or write.
alter table public.feedback enable row level security;

create index if not exists feedback_created_at on public.feedback (created_at desc);

-- Private bucket for screenshots, 3 MB cap, images only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('feedback-screenshots', 'feedback-screenshots', false, 3000000, array['image/png', 'image/jpeg'])
on conflict (id) do nothing;

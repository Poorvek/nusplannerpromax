-- Run once in the Supabase SQL editor. Sets up storage for "Sync devices". Safe to run again.

-- One row per sync code. The app encrypts everything on the device, so nothing here can be read without the code.
create table if not exists public.synced_plans (
  -- A hash made from the code. The code itself is never sent to the server.
  id text primary key check (id ~ '^[0-9a-f]{64}$'),
  -- Goes up by one with each save, so two devices saving at once cannot overwrite each other.
  revision int not null default 1,
  -- Encrypted and compressed: plans and settings together.
  data text not null check (char_length(data) <= 400000),
  updated_at timestamptz not null default now()
);

-- Row level security on with no policies: only the server's secret key can read or write.
alter table public.synced_plans enable row level security;

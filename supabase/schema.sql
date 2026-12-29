-- =====================================================================
-- SNAPTOGETHER — Supabase PostgreSQL Schema, RLS, Private Storage & Realtime
-- Run this script in your Supabase Dashboard SQL Editor.
-- =====================================================================

create extension if not exists "pgcrypto";

-- 1. Remote Photobooth Rooms (now includes synchronized shared_design JSON)
create table if not exists public.rooms (
  code text primary key check (char_length(code) = 6),
  host_id text not null,
  host_name text not null default 'Host',
  template_id text not null default 'remote-split-4',
  photo_count integer not null default 4 check (photo_count in (2, 4)),
  countdown_seconds integer not null default 3 check (countdown_seconds in (3, 5, 10)),
  shared_filter_id text not null default 'korean-studio',
  shared_design jsonb not null default '{}'::jsonb,
  status text not null default 'lobby' check (status in ('lobby', 'countdown', 'capturing', 'review', 'completed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours')
);

alter table public.rooms add column if not exists shared_design jsonb not null default '{}'::jsonb;

-- 2. Room Participants
create table if not exists public.room_participants (
  id text primary key,
  room_code text not null references public.rooms(code) on delete cascade,
  display_name text not null,
  role text not null check (role in ('host', 'guest')),
  is_ready boolean not null default false,
  joined_at timestamptz not null default now()
);

-- 3. Room Shots
create table if not exists public.room_shots (
  id uuid primary key default gen_random_uuid(),
  room_code text not null references public.rooms(code) on delete cascade,
  participant_id text not null,
  owner_role text not null check (owner_role in ('host', 'guest')),
  owner_name text not null,
  slot_index integer not null,
  storage_path text not null,
  created_at timestamptz not null default now()
);

-- 4. User Saved Creations (private archive)
create table if not exists public.creations (
  id text primary key,
  user_id uuid references auth.users(id) on delete cascade,
  title text not null default 'SnapTogether Strip',
  mode text not null default 'single' check (mode in ('single', 'remote')),
  template_id text not null,
  filter_id text not null,
  image_url text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- 5. Shared Photos (QR Code / /p/:shareId lookup table — strictly verified via Edge Function)
create table if not exists public.shared_photos (
  share_id text primary key check (char_length(share_id) >= 12),
  creation_id text not null,
  owner_id uuid references auth.users(id) on delete set null,
  room_code text references public.rooms(code) on delete set null,
  title text not null default 'SnapTogether Memory',
  mode text not null default 'single' check (mode in ('single', 'remote')),
  storage_path text not null,
  caption text not null default '',
  date_text text not null default '',
  visibility text not null default 'private' check (visibility in ('private', 'unlisted', 'disabled')),
  allow_download boolean not null default true,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_shared_photos_owner on public.shared_photos(owner_id);
create index if not exists idx_shared_photos_room on public.shared_photos(room_code);

-- 6. User Favourite Filters
create table if not exists public.favorite_filters (
  user_id uuid primary key references auth.users(id) on delete cascade,
  filter_ids text[] not null default array[]::text[],
  updated_at timestamptz not null default now()
);

-- 7. Row Level Security (RLS)
alter table public.rooms enable row level security;
alter table public.room_participants enable row level security;
alter table public.room_shots enable row level security;
alter table public.creations enable row level security;
alter table public.shared_photos enable row level security;
alter table public.favorite_filters enable row level security;

-- Rooms
drop policy if exists "Rooms readable by code" on public.rooms;
drop policy if exists "Anyone can create room" on public.rooms;
drop policy if exists "Room updates allowed" on public.rooms;
create policy "Rooms readable by code" on public.rooms for select using (true);
create policy "Anyone can create room" on public.rooms for insert with check (true);
create policy "Room updates allowed" on public.rooms for update using (true);

drop policy if exists "Participants readable" on public.room_participants;
drop policy if exists "Participants insertable" on public.room_participants;
drop policy if exists "Participants updatable" on public.room_participants;
create policy "Participants readable" on public.room_participants for select using (true);
create policy "Participants insertable" on public.room_participants for insert with check (true);
create policy "Participants updatable" on public.room_participants for update using (true);

drop policy if exists "Shots readable" on public.room_shots;
drop policy if exists "Shots insertable" on public.room_shots;
create policy "Shots readable" on public.room_shots for select using (true);
create policy "Shots insertable" on public.room_shots for insert with check (true);

-- Creations: private to owner
drop policy if exists "Users view own creations" on public.creations;
drop policy if exists "Users insert own creations" on public.creations;
drop policy if exists "Users delete own creations" on public.creations;
create policy "Users view own creations" on public.creations
  for select using (auth.uid() = user_id);
create policy "Users insert own creations" on public.creations
  for insert with check (auth.uid() = user_id);
create policy "Users delete own creations" on public.creations
  for delete using (auth.uid() = user_id);

-- Shared Photos: NO public select-all! Public reads happen ONLY via the
-- `shared-photo` Edge Function which checks visibility & issues short-lived signed URLs.
drop policy if exists "Owners select own shared photos" on public.shared_photos;
drop policy if exists "Owners insert shared photos" on public.shared_photos;
drop policy if exists "Owners update shared photos" on public.shared_photos;
drop policy if exists "Owners delete shared photos" on public.shared_photos;

create policy "Owners select own shared photos" on public.shared_photos
  for select using (auth.uid() = owner_id);
create policy "Owners insert shared photos" on public.shared_photos
  for insert with check (auth.uid() = owner_id or (owner_id is null and room_code is not null));
create policy "Owners update shared photos" on public.shared_photos
  for update using (auth.uid() = owner_id);
create policy "Owners delete shared photos" on public.shared_photos
  for delete using (auth.uid() = owner_id);

-- Favorites
drop policy if exists "Users manage own favorites" on public.favorite_filters;
create policy "Users manage own favorites" on public.favorite_filters
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 8. Storage buckets
-- Legacy user creations bucket (owner-scoped)
insert into storage.buckets (id, name, public)
values ('creations', 'creations', false)
on conflict (id) do nothing;

-- PRIVATE shared-photos bucket for QR-code photos (served via signed URLs only!)
insert into storage.buckets (id, name, public)
values ('shared-photos', 'shared-photos', false)
on conflict (id) do update set public = false;

drop policy if exists "Users upload own creation files" on storage.objects;
drop policy if exists "Users read own creation files" on storage.objects;
create policy "Users upload own creation files"
  on storage.objects for insert
  with check (bucket_id = 'creations' and auth.uid()::text = (storage.foldername(name))[1]);
create policy "Users read own creation files"
  on storage.objects for select
  using (bucket_id = 'creations' and auth.uid()::text = (storage.foldername(name))[1]);

drop policy if exists "Owners upload shared photos" on storage.objects;
drop policy if exists "Owners update shared photos" on storage.objects;
drop policy if exists "Owners delete shared photos" on storage.objects;
drop policy if exists "Owners read shared photos" on storage.objects;

create policy "Owners upload shared photos"
  on storage.objects for insert
  with check (
    bucket_id = 'shared-photos'
    and (auth.uid()::text = (storage.foldername(name))[1] or (storage.foldername(name))[1] = 'shared-rooms')
  );

create policy "Owners update shared photos"
  on storage.objects for update
  using (bucket_id = 'shared-photos' and auth.uid()::text = (storage.foldername(name))[1]);

create policy "Owners delete shared photos"
  on storage.objects for delete
  using (bucket_id = 'shared-photos' and auth.uid()::text = (storage.foldername(name))[1]);

create policy "Owners read shared photos"
  on storage.objects for select
  using (bucket_id = 'shared-photos' and auth.uid()::text = (storage.foldername(name))[1]);

-- 9. Realtime publication
do $$
begin
  alter publication supabase_realtime add table public.rooms;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.room_participants;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.room_shots;
exception when duplicate_object then null;
end $$;

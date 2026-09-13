-- =============================================================================
-- FarmEasy — Supabase Database Migration (Phase 1)
-- Tables: profiles, crops, analyses
-- Run this entire file in the Supabase Dashboard SQL Editor.
-- =============================================================================


-- =============================================================================
-- 1. PROFILES TABLE
-- =============================================================================
-- The profiles.id is the same UUID as auth.users.id (no separate user_id).
-- A trigger (section 2) auto-creates a row here when a user signs up.

create table public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  full_name  text,
  phone      text,
  location   text,
  role       text not null default 'farmer'
               check (role in ('farmer', 'shopkeeper', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table  public.profiles            is 'User profile, one per auth.users row.';
comment on column public.profiles.role       is 'Application role: farmer (default), shopkeeper, or admin.';
comment on column public.profiles.location   is 'District or region, e.g. South Karnataka.';


-- =============================================================================
-- 2. AUTO-CREATE PROFILE ON SIGN-UP (TRIGGER)
-- =============================================================================
-- When a new row is inserted into auth.users, automatically create a matching
-- profiles row. Pulls full_name from sign-up metadata if provided.

create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, new.raw_user_meta_data ->> 'full_name');
  return new;
end;
$$ language plpgsql security definer;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();


-- =============================================================================
-- 3. UPDATED_AT AUTO-UPDATE FUNCTION
-- =============================================================================
-- Reusable trigger function: sets updated_at = now() on every UPDATE.

create or replace function public.update_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

-- Apply to profiles
create trigger profiles_updated_at
  before update on public.profiles
  for each row execute function public.update_updated_at();


-- =============================================================================
-- 4. CROPS TABLE
-- =============================================================================
-- Registry of crops a farmer grows (e.g. "Tomato", "Potato").

create table public.crops (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  crop_name  text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table  public.crops           is 'Crops registered by a farmer.';
comment on column public.crops.crop_name is 'Free-text crop name, e.g. Tomato.';

-- Apply updated_at trigger to crops
create trigger crops_updated_at
  before update on public.crops
  for each row execute function public.update_updated_at();


-- =============================================================================
-- 5. ANALYSES TABLE
-- =============================================================================
-- Each row is one crop-check: an image sent to FastAPI for disease prediction.
-- predicted_disease, confidence, and confidence_level are nullable to support
-- a "pending" state before the ML service returns results.

create table public.analyses (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references public.profiles(id) on delete cascade,
  crop_id          uuid references public.crops(id) on delete set null,
  image_url        text not null,
  predicted_disease text,
  confidence       real,
  confidence_level text check (confidence_level in ('high', 'medium', 'low')),
  created_at       timestamptz not null default now()
);

comment on table  public.analyses                  is 'Crop disease analysis results from the ML service.';
comment on column public.analyses.crop_id          is 'Optional link to the farmer''s registered crop.';
comment on column public.analyses.image_url        is 'Supabase Storage path to the uploaded crop/leaf image.';
comment on column public.analyses.confidence       is 'ML model confidence score (0.0 – 1.0).';
comment on column public.analyses.confidence_level is 'Bucketed confidence: high, medium, or low.';


-- =============================================================================
-- 6. ROW LEVEL SECURITY (RLS)
-- =============================================================================

-- ---- profiles ----
alter table public.profiles enable row level security;

create policy "Users can view their own profile"
  on public.profiles for select
  using (auth.uid() = id);

create policy "Users can update their own profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- INSERT is handled by the trigger (security definer), so no insert policy
-- needed for normal users.

-- ---- crops ----
alter table public.crops enable row level security;

create policy "Users can view their own crops"
  on public.crops for select
  using (auth.uid() = user_id);

create policy "Users can insert their own crops"
  on public.crops for insert
  with check (auth.uid() = user_id);

create policy "Users can update their own crops"
  on public.crops for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete their own crops"
  on public.crops for delete
  using (auth.uid() = user_id);

-- ---- analyses ----
alter table public.analyses enable row level security;

create policy "Users can view their own analyses"
  on public.analyses for select
  using (auth.uid() = user_id);

create policy "Users can insert their own analyses"
  on public.analyses for insert
  with check (auth.uid() = user_id);

create policy "Users can update their own analyses"
  on public.analyses for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete their own analyses"
  on public.analyses for delete
  using (auth.uid() = user_id);


-- =============================================================================
-- 7. SUPABASE STORAGE — crop-images BUCKET
-- =============================================================================
-- Private bucket for crop/leaf images. Path convention: {user_id}/{filename}

insert into storage.buckets (id, name, public)
values ('crop-images', 'crop-images', false);

-- Upload: authenticated users can upload to their own folder
create policy "Users can upload their own crop images"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'crop-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Read: users can read their own images
create policy "Users can view their own crop images"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'crop-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Delete: users can delete their own images
create policy "Users can delete their own crop images"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'crop-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );


-- =============================================================================
-- 8. INDEXES
-- =============================================================================

create index idx_crops_user_id       on public.crops    (user_id);
create index idx_analyses_user_id    on public.analyses (user_id);
create index idx_analyses_created_at on public.analyses (created_at desc);


-- =============================================================================
-- Done! Verify in the Supabase Dashboard:
--   * Table Editor -> profiles, crops, analyses should appear
--   * Authentication -> Policies -> RLS policies should be listed
--   * Storage -> crop-images bucket should exist
--   * Sign up a test user -> a profiles row should be auto-created
-- =============================================================================

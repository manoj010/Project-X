-- Reconstructed from the application code: the original file was never committed.
-- The hosted project already records this version, so it only runs when building a new database.
-- To compare with production: supabase db dump --linked --schema public
create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null default 'Untitled note' check (char_length(title) <= 200),
  content text not null default '',
  tags text[] not null default '{}' check (cardinality(tags) <= 10),
  is_pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists notes_user_updated_idx on public.notes (user_id, updated_at desc);

alter table public.notes enable row level security;

create policy "Users can read their own notes" on public.notes for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users can create their own notes" on public.notes for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users can update their own notes" on public.notes for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users can delete their own notes" on public.notes for delete to authenticated using ((select auth.uid()) = user_id);

create table public.vault_metadata (
  user_id uuid primary key references auth.users(id) on delete cascade,
  salt text not null check (char_length(salt) between 16 and 256),
  verifier_ciphertext text not null,
  verifier_iv text not null check (char_length(verifier_iv) between 12 and 64),
  kdf_iterations integer not null default 600000 check (kdf_iterations >= 300000),
  version smallint not null default 1 check (version = 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.vault_metadata is 'Per-user client-side encryption parameters. Master passwords and derived keys are never stored.';

create table public.vault_items (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  ciphertext text not null,
  iv text not null check (char_length(iv) between 12 and 64),
  version smallint not null default 1 check (version = 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.vault_items is 'Opaque AES-GCM ciphertext for private vault entries.';
create index vault_items_user_updated_idx on public.vault_items (user_id, updated_at desc);
alter table public.vault_metadata enable row level security;
alter table public.vault_items enable row level security;
revoke all on table public.vault_metadata from anon, authenticated;
revoke all on table public.vault_items from anon, authenticated;
grant select, insert, update on table public.vault_metadata to authenticated;
grant select, insert, update, delete on table public.vault_items to authenticated;
grant all on table public.vault_metadata to service_role;
grant all on table public.vault_items to service_role;

create policy "Users can read their own vault metadata" on public.vault_metadata for select to authenticated using ((select auth.uid()) is not null and (select auth.uid()) = user_id);
create policy "Users can create their own vault metadata" on public.vault_metadata for insert to authenticated with check ((select auth.uid()) is not null and (select auth.uid()) = user_id);
create policy "Users can update their own vault metadata" on public.vault_metadata for update to authenticated using ((select auth.uid()) is not null and (select auth.uid()) = user_id) with check ((select auth.uid()) is not null and (select auth.uid()) = user_id);
create policy "Users can read their own vault items" on public.vault_items for select to authenticated using ((select auth.uid()) is not null and (select auth.uid()) = user_id);
create policy "Users can create their own vault items" on public.vault_items for insert to authenticated with check ((select auth.uid()) is not null and (select auth.uid()) = user_id);
create policy "Users can update their own vault items" on public.vault_items for update to authenticated using ((select auth.uid()) is not null and (select auth.uid()) = user_id) with check ((select auth.uid()) is not null and (select auth.uid()) = user_id);
create policy "Users can delete their own vault items" on public.vault_items for delete to authenticated using ((select auth.uid()) is not null and (select auth.uid()) = user_id);

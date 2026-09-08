alter table public.notes
  add column if not exists collection text not null default '' check (char_length(collection) <= 80);

alter table public.snippets
  add column if not exists collection text not null default '' check (char_length(collection) <= 80);

create index if not exists notes_user_collection_idx on public.notes (user_id, collection) where archived_at is null;
create index if not exists snippets_user_collection_idx on public.snippets (user_id, collection) where archived_at is null;

create or replace function public.delete_own_account()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from auth.users where id = auth.uid();
$$;

revoke all on function public.delete_own_account() from public, anon;
grant execute on function public.delete_own_account() to authenticated;
comment on function public.delete_own_account() is 'Deletes only the authenticated caller; owned workspace rows cascade.';

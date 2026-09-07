create table public.snippets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null default 'Untitled snippet' check (char_length(title) <= 200),
  code text not null default '',
  language text not null default 'plaintext' check (char_length(language) between 1 and 50),
  tags text[] not null default '{}',
  is_pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint snippets_tags_limit check (cardinality(tags) <= 10)
);

comment on table public.snippets is 'Private reusable code snippets owned by individual authenticated users.';

create index snippets_user_updated_idx on public.snippets (user_id, updated_at desc);
create index snippets_user_pinned_updated_idx on public.snippets (user_id, is_pinned desc, updated_at desc);

alter table public.snippets enable row level security;

revoke all on table public.snippets from anon;
revoke all on table public.snippets from authenticated;
grant select, insert, update, delete on table public.snippets to authenticated;
grant all on table public.snippets to service_role;

create policy "Users can read their own snippets"
on public.snippets for select
to authenticated
using ((select auth.uid()) is not null and (select auth.uid()) = user_id);

create policy "Users can create their own snippets"
on public.snippets for insert
to authenticated
with check ((select auth.uid()) is not null and (select auth.uid()) = user_id);

create policy "Users can update their own snippets"
on public.snippets for update
to authenticated
using ((select auth.uid()) is not null and (select auth.uid()) = user_id)
with check ((select auth.uid()) is not null and (select auth.uid()) = user_id);

create policy "Users can delete their own snippets"
on public.snippets for delete
to authenticated
using ((select auth.uid()) is not null and (select auth.uid()) = user_id);

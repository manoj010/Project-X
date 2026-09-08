alter table public.notes
  add column if not exists archived_at timestamptz;

alter table public.snippets
  add column if not exists archived_at timestamptz;

create index if not exists notes_user_archived_at_idx
  on public.notes (user_id, archived_at desc)
  where archived_at is not null;

create index if not exists snippets_user_archived_at_idx
  on public.snippets (user_id, archived_at desc)
  where archived_at is not null;

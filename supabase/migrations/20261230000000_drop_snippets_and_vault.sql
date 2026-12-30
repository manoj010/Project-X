-- Removes the snippets and secrets vault features. This permanently deletes their data.
drop function if exists public.rotate_vault_key(jsonb, jsonb);
drop table if exists public.vault_items;
drop table if exists public.vault_metadata;
drop table if exists public.snippets;

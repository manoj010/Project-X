alter function public.rotate_vault_key(jsonb, jsonb) security invoker;

revoke all on function public.delete_own_account() from public, anon;
grant execute on function public.delete_own_account() to authenticated;

revoke all on function public.rotate_vault_key(jsonb, jsonb) from public, anon;
grant execute on function public.rotate_vault_key(jsonb, jsonb) to authenticated;

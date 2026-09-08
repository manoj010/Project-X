create or replace function public.rotate_vault_key(new_metadata jsonb, new_items jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare caller uuid := auth.uid(); item jsonb;
begin
  if caller is null then raise exception 'Authentication required'; end if;
  if jsonb_typeof(new_items) <> 'array' then raise exception 'Items must be an array'; end if;
  update public.vault_metadata set salt = new_metadata->>'salt', verifier_ciphertext = new_metadata->>'verifier_ciphertext', verifier_iv = new_metadata->>'verifier_iv', kdf_iterations = (new_metadata->>'kdf_iterations')::integer, updated_at = now() where user_id = caller;
  for item in select value from jsonb_array_elements(new_items) loop
    update public.vault_items set ciphertext = item->>'ciphertext', iv = item->>'iv', updated_at = now() where id = (item->>'id')::uuid and user_id = caller;
    if not found then raise exception 'Invalid vault item'; end if;
  end loop;
end;
$$;
revoke all on function public.rotate_vault_key(jsonb, jsonb) from public, anon;
grant execute on function public.rotate_vault_key(jsonb, jsonb) to authenticated;

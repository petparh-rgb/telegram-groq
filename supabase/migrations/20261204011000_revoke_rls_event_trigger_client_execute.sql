-- rls_auto_enable is a SECURITY DEFINER event-trigger function, not an RPC.
-- The event trigger is owned by postgres and does not need client EXECUTE grants.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    execute 'revoke all on function public.rls_auto_enable() from public, anon, authenticated';
  end if;
end
$$;

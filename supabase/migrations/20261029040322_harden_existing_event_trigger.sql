-- Existing project setup helper is an event trigger, not a client API.
-- Keep the DDL trigger intact; remove unnecessary direct client execution.
do $$ begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end $$;

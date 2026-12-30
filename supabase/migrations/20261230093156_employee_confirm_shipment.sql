-- One explicit employee confirmation. Never accept a shop, user or status from the client.
create function private.confirm_shipment(p_code text)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  employee_shop uuid;
  shipment_status text;
begin
  select p.shop_id into employee_shop from public.profiles p
  where p.id = (select auth.uid()) and p.active and p.role = 'employee'
    and private.session_valid()
  for share;

  if employee_shop is null then
    raise exception 'Active employee session required' using errcode = '42501';
  end if;
  if p_code is null or p_code !~ '^[A-Za-z0-9_-]{1,80}$' then
    raise exception 'Invalid tracking code' using errcode = '22023';
  end if;

  insert into public.shipments (shop_id, tracking_code)
    values (employee_shop, p_code)
    on conflict (shop_id, tracking_code) do nothing;

  select s.status into strict shipment_status from public.shipments s
  where s.shop_id = employee_shop and s.tracking_code = p_code;
  return shipment_status;
end;
$$;

create function public.confirm_shipment(p_code text)
returns text
language sql security invoker set search_path = ''
as $$
  select private.confirm_shipment(p_code);
$$;

revoke all on function private.confirm_shipment(text), public.confirm_shipment(text) from public, anon, authenticated;
grant execute on function private.confirm_shipment(text), public.confirm_shipment(text) to authenticated;

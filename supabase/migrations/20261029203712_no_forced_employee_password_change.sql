-- Employees can sign in and work immediately without being forced to change their initial or reset password.
update public.profiles set must_change_password = false where must_change_password = true;

create or replace function private.current_shop() returns uuid language sql stable security definer set search_path = '' as $$
  select shop_id from public.profiles where id = (select auth.uid()) and active and private.session_valid();
$$;

create or replace function private.is_owner() returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.profiles where id = (select auth.uid()) and active and role = 'owner' and private.session_valid());
$$;

create or replace function private.provision_account() returns trigger language plpgsql security definer set search_path = '' as $$
declare request jsonb := new.raw_app_meta_data->'packguard_provision'; actor public.profiles; shop uuid;
begin
  if request is null or exists(select 1 from public.profiles where id=new.id) then return new; end if;
  if request->>'username' is null or new.email <> (request->>'username') || '@accounts.packguard.invalid' then raise exception 'Invalid account identity'; end if;
  if request->>'kind' = 'owner' then
    insert into public.shops(name) values(request->>'shop_name') returning id into shop;
    insert into public.profiles(id,shop_id,role,employee_code,username,must_change_password)
      values(new.id,shop,'owner',request->>'employee_code',request->>'username',false);
  elsif request->>'kind' = 'employee' then
    select * into actor from public.profiles where id = (request->>'actor_id')::uuid and active and role='owner' for share;
    if actor.id is null or not exists(select 1 from auth.sessions where user_id=actor.id and id::text=request->>'actor_session_id' and (not_after is null or not_after>now())) then
      raise exception 'Owner authorization expired' using errcode='42501';
    end if;
    insert into public.profiles(id,shop_id,role,employee_code,username,must_change_password)
      values(new.id,actor.shop_id,'employee',request->>'employee_code',request->>'username',false);
  else raise exception 'Invalid provisioning request'; end if;
  return new;
end;
$$;

create or replace function private.password_transition() returns trigger language plpgsql security definer set search_path = '' as $$
declare target public.profiles; actor public.profiles; final_user auth.users; op jsonb;
  previous_nonce text := coalesce(old.raw_app_meta_data->'packguard_password'->>'nonce','');
  prior_sessions uuid[];
begin
  if new.encrypted_password is not distinct from old.encrypted_password then return new; end if;
  select * into target from public.profiles where id=new.id for update;
  if target.id is null then return new; end if;
  delete from private.password_session_snapshots where transaction_id=txid_current() and user_id=new.id
    returning session_ids into prior_sessions;
  select * into final_user from auth.users where id=new.id;
  op:=final_user.raw_app_meta_data->'packguard_password';
  if op is null or coalesce(op->>'nonce','') = previous_nonce or coalesce(op->>'expected_nonce','') <> previous_nonce then
    raise exception 'Use PackGuard password flow' using errcode='42501';
  end if;
  select * into actor from public.profiles where id=(op->>'actor_id')::uuid and active;
  if actor.id is null then raise exception 'Password authorization expired' using errcode='42501'; end if;
  if op->>'kind'='reset' then
    if actor.role<>'owner' or target.role<>'employee' or actor.shop_id<>target.shop_id
      or not exists(select 1 from auth.sessions where user_id=actor.id and id::text=op->>'actor_session_id' and (not_after is null or not_after>now()))
      or not exists(select 1 from auth.sessions where user_id=actor.id and id::text=op->>'proof_session_id' and (not_after is null or not_after>now())) then
      raise exception 'Employee not authorized' using errcode='42501';
    end if;
  elsif op->>'kind'='change' then
    if actor.id<>target.id
      or not coalesce((op->>'actor_session_id')::uuid = any(prior_sessions),false)
      or not coalesce((op->>'proof_session_id')::uuid = any(prior_sessions),false) then
      raise exception 'Current password proof required' using errcode='42501';
    end if;
  else raise exception 'Invalid password operation'; end if;
  update public.profiles set must_change_password=false where id=new.id;
  delete from auth.sessions where user_id=new.id;
  return new;
end;
$$;


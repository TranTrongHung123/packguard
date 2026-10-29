alter table public.profiles add column username text unique
  check (username is null or username ~ '^[a-z0-9][a-z0-9_.-]{3,39}$');
alter table public.profiles add column must_change_password boolean not null default false;

-- Checking the actual session makes a reset effective before the old JWT expires.
create function private.session_valid() returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from auth.sessions s where s.user_id = (select auth.uid())
    and s.id::text = (select auth.jwt()->>'session_id') and (s.not_after is null or s.not_after > now()));
$$;
revoke all on function private.session_valid() from public, anon, authenticated;
grant execute on function private.session_valid() to authenticated;
create or replace function private.current_shop() returns uuid language sql stable security definer set search_path = '' as $$
  select shop_id from public.profiles where id = (select auth.uid()) and active and not must_change_password and private.session_valid();
$$;
create or replace function private.is_owner() returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.profiles where id = (select auth.uid()) and active and not must_change_password and role = 'owner' and private.session_valid());
$$;
drop policy profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated using (
  (id = (select auth.uid()) and (select private.session_valid()))
  or (shop_id = (select private.current_shop()) and (select private.is_owner()))
);

-- Preserve the tested recorder registration implementation, adding the new access gate.
alter function private.prepare_video(uuid,text,timestamptz,double precision,text,text,bigint) rename to prepare_video_internal;
revoke all on function private.prepare_video_internal(uuid,text,timestamptz,double precision,text,text,bigint) from public, anon, authenticated;
create function private.prepare_video(p_id uuid, p_code text, p_started_at timestamptz,
  p_duration_ms double precision, p_outcome text, p_mime_type text, p_size_bytes bigint)
returns public.videos language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or private.current_shop() is null then raise exception 'Active membership and permanent password required' using errcode = '42501'; end if;
  return private.prepare_video_internal(p_id,p_code,p_started_at,p_duration_ms,p_outcome,p_mime_type,p_size_bytes);
end;
$$;
revoke all on function private.prepare_video(uuid,text,timestamptz,double precision,text,text,bigint) from public, anon, authenticated;
grant execute on function private.prepare_video(uuid,text,timestamptz,double precision,text,text,bigint) to authenticated;
-- Rebind the public wrapper to the guarded function after the original was renamed.
create or replace function public.prepare_video(p_id uuid, p_code text, p_started_at timestamptz,
  p_duration_ms double precision, p_outcome text, p_mime_type text, p_size_bytes bigint)
returns public.videos language sql security invoker set search_path = '' as $$
  select private.prepare_video(p_id,p_code,p_started_at,p_duration_ms,p_outcome,p_mime_type,p_size_bytes);
$$;

-- Only server Admin API can supply app_metadata. Never read user_metadata for grants.
-- Auth account, shop and profile creation commit or roll back together.
create function private.provision_account() returns trigger language plpgsql security definer set search_path = '' as $$
declare request jsonb := new.raw_app_meta_data->'packguard_provision'; actor public.profiles; shop uuid;
begin
  if request is null then return new; end if;
  if request->>'username' is null or new.email <> (request->>'username') || '@accounts.packguard.invalid' then
    raise exception 'Invalid account identity';
  end if;
  if request->>'kind' = 'owner' then
    insert into public.shops(name) values(request->>'shop_name') returning id into shop;
    insert into public.profiles(id,shop_id,role,employee_code,username)
      values(new.id,shop,'owner',request->>'employee_code',request->>'username');
  elsif request->>'kind' = 'employee' then
    select * into actor from public.profiles where id = (request->>'actor_id')::uuid and active and role='owner' and not must_change_password for share;
    if actor.id is null or not exists(select 1 from auth.sessions where user_id=actor.id and id::text=request->>'actor_session_id' and (not_after is null or not_after>now())) then
      raise exception 'Owner authorization expired' using errcode='42501';
    end if;
    insert into public.profiles(id,shop_id,role,employee_code,username,must_change_password)
      values(new.id,actor.shop_id,'employee',request->>'employee_code',request->>'username',true);
  else raise exception 'Invalid provisioning request'; end if;
  return new;
end;
$$;
revoke all on function private.provision_account() from public, anon, authenticated;
create trigger packguard_provision_account after insert on auth.users for each row execute function private.provision_account();

-- An admin reset and an employee password change both go through the Edge boundary.
-- The trusted operation marker changes with the password in one Auth transaction.
create function private.password_transition() returns trigger language plpgsql security definer set search_path = '' as $$
declare target public.profiles; actor public.profiles; op jsonb := new.raw_app_meta_data->'packguard_password'; previous_nonce text := coalesce(old.raw_app_meta_data->'packguard_password'->>'nonce','');
begin
  if new.encrypted_password is not distinct from old.encrypted_password then return new; end if;
  select * into target from public.profiles where id=new.id for update;
  if target.id is null then return new; end if;
  if op is null or coalesce(op->>'nonce','') = previous_nonce or coalesce(op->>'expected_nonce','') <> previous_nonce then
    raise exception 'Use PackGuard password flow' using errcode='42501';
  end if;
  select * into actor from public.profiles where id=(op->>'actor_id')::uuid and active;
  if actor.id is null or not exists(select 1 from auth.sessions where user_id=actor.id and id::text=op->>'actor_session_id' and (not_after is null or not_after>now())) then
    raise exception 'Password authorization expired' using errcode='42501';
  end if;
  if op->>'kind'='reset' then
    if actor.role<>'owner' or actor.must_change_password or target.role<>'employee' or actor.shop_id<>target.shop_id then
      raise exception 'Employee not authorized' using errcode='42501';
    end if;
  elsif op->>'kind'='change' then
    if actor.id<>target.id or not exists(select 1 from auth.sessions where user_id=target.id and id::text=op->>'proof_session_id' and (not_after is null or not_after>now())) then
      raise exception 'Current password proof required' using errcode='42501';
    end if;
  else raise exception 'Invalid password operation'; end if;
  update public.profiles set must_change_password=(op->>'kind'='reset') where id=new.id;
  delete from auth.sessions where user_id=new.id;
  return new;
end;
$$;
revoke all on function private.password_transition() from public, anon, authenticated;
create trigger packguard_password_transition after update of encrypted_password on auth.users for each row execute function private.password_transition();

create table private.account_rate_limits (
  key text primary key,
  window_start timestamptz not null,
  attempts integer not null
);
alter table private.account_rate_limits enable row level security;
revoke all on private.account_rate_limits from public, anon, authenticated;
grant usage on schema private to service_role;
grant select,insert,update,delete on private.account_rate_limits to service_role;
create function public.account_rate_limit(p_key text,p_limit integer,p_window_seconds integer) returns boolean
language plpgsql security invoker set search_path='' as $$
declare attempts integer; now_at timestamptz:=clock_timestamp();
begin
  if length(p_key)>200 or p_limit<1 or p_window_seconds<1 then raise exception 'Invalid rate limit'; end if;
  delete from private.account_rate_limits where window_start < now_at - interval '1 day';
  insert into private.account_rate_limits as r(key,window_start,attempts) values(p_key,now_at,1)
  on conflict(key) do update set
    window_start=case when r.window_start < now_at-make_interval(secs=>p_window_seconds) then now_at else r.window_start end,
    attempts=case when r.window_start < now_at-make_interval(secs=>p_window_seconds) then 1 else r.attempts+1 end
  returning r.attempts into attempts;
  return attempts<=p_limit;
end;
$$;
revoke all on function public.account_rate_limit(text,integer,integer) from public,anon,authenticated;
grant execute on function public.account_rate_limit(text,integer,integer) to service_role;

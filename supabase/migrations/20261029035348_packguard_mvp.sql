-- Membership comes only from provisioned profiles, never user-editable JWT metadata.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

create table public.shops (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 120),
  created_at timestamptz not null default now()
);
create table public.profiles (
  id uuid primary key references auth.users(id) on delete restrict,
  shop_id uuid not null references public.shops(id) on delete restrict,
  role text not null check (role in ('owner', 'employee')),
  employee_code text not null check (employee_code ~ '^[A-Za-z0-9_-]{1,40}$'),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (shop_id, employee_code), unique (shop_id, id)
);
create table public.shipments (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete restrict,
  tracking_code text not null check (tracking_code ~ '^[A-Za-z0-9_-]{1,80}$'),
  status text not null default 'pending' check (status in ('pending', 'completed', 'interrupted')),
  created_at timestamptz not null default now(),
  unique (shop_id, tracking_code), unique (shop_id, id)
);
create table public.packing_sessions (
  id uuid primary key,
  shop_id uuid not null references public.shops(id) on delete restrict,
  shipment_id uuid not null,
  employee_id uuid not null,
  employee_code text not null,
  started_at timestamptz not null,
  ended_at timestamptz not null,
  duration_ms double precision not null check (duration_ms >= 0 and duration_ms < 86400000),
  outcome text not null check (outcome in ('complete', 'interrupted', 'incomplete')),
  created_at timestamptz not null default now(),
  check (ended_at >= started_at),
  foreign key (shop_id, shipment_id) references public.shipments(shop_id, id),
  foreign key (shop_id, employee_id) references public.profiles(shop_id, id),
  unique (shop_id, id)
);
create index packing_sessions_shipment on public.packing_sessions(shop_id, shipment_id, started_at desc);
create index packing_sessions_employee on public.packing_sessions(shop_id, employee_id);
create index packing_sessions_recent on public.packing_sessions(shop_id, started_at desc, id);
create table public.videos (
  id uuid primary key,
  shop_id uuid not null references public.shops(id) on delete restrict,
  session_id uuid not null unique,
  object_path text not null unique,
  mime_type text not null check (mime_type in ('video/mp4', 'video/webm')),
  size_bytes bigint not null check (size_bytes > 0),
  sync_status text not null default 'pending' check (sync_status in ('pending', 'uploading', 'synced', 'error')),
  synced_at timestamptz,
  foreign key (shop_id, session_id) references public.packing_sessions(shop_id, id),
  check ((sync_status = 'synced') = (synced_at is not null))
);
create index videos_shop_session on public.videos(shop_id, session_id);

alter table public.shops enable row level security;
alter table public.profiles enable row level security;
alter table public.shipments enable row level security;
alter table public.packing_sessions enable row level security;
alter table public.videos enable row level security;
revoke all on public.shops, public.profiles, public.shipments, public.packing_sessions, public.videos from public, anon, authenticated;
grant select on public.shops, public.profiles, public.shipments, public.packing_sessions, public.videos to authenticated;
grant insert (shop_id, tracking_code) on public.shipments to authenticated;
grant all on public.shops, public.profiles, public.shipments, public.packing_sessions, public.videos to service_role;

-- Definer lookup avoids recursive profiles policies; fixed search_path and caller identity.
create function private.current_shop() returns uuid language sql stable security definer set search_path = '' as $$
  select shop_id from public.profiles where id = (select auth.uid()) and active;
$$;
create function private.is_owner() returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.profiles where id = (select auth.uid()) and active and role = 'owner');
$$;
revoke all on function private.current_shop(), private.is_owner() from public, anon, authenticated;
grant execute on function private.current_shop(), private.is_owner() to authenticated;
create policy shops_read on public.shops for select to authenticated using (id = (select private.current_shop()));
create policy profiles_read on public.profiles for select to authenticated using (
  id = (select auth.uid()) or (shop_id = (select private.current_shop()) and (select private.is_owner()))
);
create policy shipments_read on public.shipments for select to authenticated using (shop_id = (select private.current_shop()));
create policy shipments_owner_insert on public.shipments for insert to authenticated with check (
  shop_id = (select private.current_shop()) and (select private.is_owner())
);
create policy sessions_read on public.packing_sessions for select to authenticated using (
  shop_id = (select private.current_shop()) and (employee_id = (select auth.uid()) or (select private.is_owner()))
);
create policy videos_read on public.videos for select to authenticated using (
  shop_id = (select private.current_shop()) and exists(select 1 from public.packing_sessions s where s.id = session_id)
);

insert into storage.buckets(id, name, public, allowed_mime_types)
values ('packing-videos', 'packing-videos', false, array['video/mp4', 'video/webm']);
create policy packing_video_read on storage.objects for select to authenticated using (
  bucket_id = 'packing-videos' and exists (
    select 1 from public.videos v where v.object_path = name and v.shop_id = (select private.current_shop())
  )
);
create policy packing_video_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'packing-videos' and exists (
    select 1 from public.videos v join public.packing_sessions s on s.id = v.session_id
    where v.object_path = name and v.shop_id = (select private.current_shop())
      and s.employee_id = (select auth.uid()) and v.sync_status <> 'synced'
  )
);
-- No UPDATE/DELETE storage policy: originals are immutable, including on retry.

-- Atomic idempotent registration; all authorization is repeated inside this privileged boundary.
create function private.prepare_video(p_id uuid, p_code text, p_started_at timestamptz,
  p_duration_ms double precision, p_outcome text, p_mime_type text, p_size_bytes bigint)
returns public.videos language plpgsql security definer set search_path = '' as $$
declare p public.profiles; shipment public.shipments; result public.videos; existing public.packing_sessions;
begin
  select * into p from public.profiles where id = (select auth.uid()) and active;
  if p.id is null then raise exception 'Active membership required' using errcode = '42501'; end if;
  select * into shipment from public.shipments where shop_id = p.shop_id and tracking_code = p_code for update;
  if shipment.id is null then raise exception 'Shipment not authorized' using errcode = '42501'; end if;
  insert into public.packing_sessions(id, shop_id, shipment_id, employee_id, employee_code, started_at, ended_at, duration_ms, outcome)
  values(p_id, p.shop_id, shipment.id, p.id, p.employee_code, p_started_at,
    p_started_at + p_duration_ms * interval '1 millisecond', p_duration_ms, p_outcome)
  on conflict (id) do nothing;
  select * into existing from public.packing_sessions where id = p_id;
  if existing.shop_id <> p.shop_id or existing.employee_id <> p.id or existing.shipment_id <> shipment.id
    or existing.started_at <> p_started_at or existing.duration_ms <> p_duration_ms or existing.outcome <> p_outcome then
    raise exception 'Session identity conflict' using errcode = '42501';
  end if;
  insert into public.videos(id, shop_id, session_id, object_path, mime_type, size_bytes)
  values(p_id, p.shop_id, p_id, p.shop_id::text || '/' || p.id::text || '/' || p_id::text ||
    case when p_mime_type = 'video/mp4' then '.mp4' else '.webm' end, p_mime_type, p_size_bytes)
  on conflict (id) do nothing;
  select * into result from public.videos where id = p_id;
  if result.mime_type <> p_mime_type or result.size_bytes <> p_size_bytes then raise exception 'Video identity conflict'; end if;
  update public.shipments set status = case when p_outcome = 'complete' then 'completed'
    when status = 'completed' then status else 'interrupted' end where id = shipment.id;
  return result;
end;
$$;
create function public.prepare_video(p_id uuid, p_code text, p_started_at timestamptz,
  p_duration_ms double precision, p_outcome text, p_mime_type text, p_size_bytes bigint)
returns public.videos language sql security invoker set search_path = '' as $$
  select private.prepare_video(p_id, p_code, p_started_at, p_duration_ms, p_outcome, p_mime_type, p_size_bytes);
$$;

create function private.confirm_video(p_id uuid) returns boolean language plpgsql security definer set search_path = '' as $$
declare v public.videos;
begin
  select v1.* into v from public.videos v1 join public.packing_sessions s on s.id = v1.session_id
  where v1.id = p_id and v1.shop_id = private.current_shop() and s.employee_id = (select auth.uid()) for update of v1;
  if v.id is null then raise exception 'Video not authorized' using errcode = '42501'; end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'packing-videos' and o.name = v.object_path
    and (o.metadata->>'size')::bigint = v.size_bytes and o.metadata->>'mimetype' = v.mime_type) then return false; end if;
  update public.videos set sync_status = 'synced', synced_at = coalesce(synced_at, now()) where id = p_id;
  return true;
end;
$$;
create function public.confirm_video(p_id uuid) returns boolean language sql security invoker set search_path = '' as $$ select private.confirm_video(p_id); $$;

create function private.set_video_status(p_id uuid, p_status text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_status not in ('pending', 'uploading', 'error') then raise exception 'Invalid status'; end if;
  update public.videos v set sync_status = p_status where v.id = p_id and v.shop_id = private.current_shop()
    and v.sync_status <> 'synced' and exists(select 1 from public.packing_sessions s where s.id = v.session_id and s.employee_id = (select auth.uid()));
  if not found then raise exception 'Video unavailable' using errcode = '42501'; end if;
end;
$$;
create function public.set_video_status(p_id uuid, p_status text) returns void language sql security invoker set search_path = '' as $$ select private.set_video_status(p_id, p_status); $$;

create function private.set_employee_active(p_id uuid, p_active boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.is_owner() then raise exception 'Owner required' using errcode = '42501'; end if;
  update public.profiles set active = p_active where id = p_id and shop_id = private.current_shop() and role = 'employee';
  if not found then raise exception 'Employee unavailable' using errcode = '42501'; end if;
end;
$$;
create function public.set_employee_active(p_id uuid, p_active boolean) returns void language sql security invoker set search_path = '' as $$ select private.set_employee_active(p_id, p_active); $$;

revoke all on function private.prepare_video(uuid,text,timestamptz,double precision,text,text,bigint), public.prepare_video(uuid,text,timestamptz,double precision,text,text,bigint),
  private.confirm_video(uuid), public.confirm_video(uuid), private.set_video_status(uuid,text), public.set_video_status(uuid,text),
  private.set_employee_active(uuid,boolean), public.set_employee_active(uuid,boolean) from public, anon, authenticated;
grant execute on function private.prepare_video(uuid,text,timestamptz,double precision,text,text,bigint), public.prepare_video(uuid,text,timestamptz,double precision,text,text,bigint),
  private.confirm_video(uuid), public.confirm_video(uuid), private.set_video_status(uuid,text), public.set_video_status(uuid,text),
  private.set_employee_active(uuid,boolean), public.set_employee_active(uuid,boolean) to authenticated;

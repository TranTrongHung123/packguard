-- Runs as postgres, exercises actual authenticated/anon roles, leaves no data behind.
begin;
insert into auth.users(id) values
 ('00000000-0000-4000-8000-000000000001'), ('00000000-0000-4000-8000-000000000002'),
 ('00000000-0000-4000-8000-000000000003');
insert into auth.sessions(id,user_id,created_at) values
 ('30000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001',now()),
 ('30000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000002',now()),
 ('30000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000003',now());
insert into public.shops(id,name) values
 ('10000000-0000-4000-8000-000000000001','TEST ONLY A'), ('10000000-0000-4000-8000-000000000002','TEST ONLY B');
insert into public.profiles(id,shop_id,role,employee_code) values
 ('00000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','owner','TEST-OWNER'),
 ('00000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002','owner','TEST-OWNER'),
 ('00000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001','employee','TEST-NV');
insert into public.shipments(shop_id,tracking_code) values
 ('10000000-0000-4000-8000-000000000001','TEST-A'), ('10000000-0000-4000-8000-000000000002','TEST-B');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000002","session_id":"30000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
select public.prepare_video('20000000-0000-4000-8000-000000000002','TEST-B','2026-10-29T00:00:00Z',1000,'complete','video/mp4',10);
insert into storage.objects(bucket_id,name,metadata) values ('packing-videos',
 '10000000-0000-4000-8000-000000000002/00000000-0000-4000-8000-000000000002/20000000-0000-4000-8000-000000000002.mp4',
 '{"size":10,"mimetype":"video/mp4"}');
-- Owner bulk import must ignore duplicates without resetting progress.
insert into public.shipments(shop_id, tracking_code) values
 ('10000000-0000-4000-8000-000000000002','TEST-B'),
 ('10000000-0000-4000-8000-000000000002','TEST-IMPORT')
 on conflict (shop_id, tracking_code) do nothing returning id;
do $$ begin
 if (select count(*) from public.shipments where tracking_code='TEST-B' and status='completed') <> 1
   or (select count(*) from public.shipments where tracking_code='TEST-IMPORT' and status='pending') <> 1 then
   raise exception 'Import changed a previous shipment or failed to add a new code';
 end if;
 begin
   perform public.confirm_shipment('TEST-OWNER');
   raise exception 'Owner used employee confirmation';
 exception when insufficient_privilege then null; end;
 if not public.confirm_video('20000000-0000-4000-8000-000000000002') then raise exception 'Own confirmation failed'; end if;
end $$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000001","session_id":"30000000-0000-4000-8000-000000000001","role":"authenticated","user_metadata":{"shop_id":"10000000-0000-4000-8000-000000000002","role":"owner"}}',true);
do $$ begin
 if (select count(*) from public.shops) <> 1 then raise exception 'Shop leak'; end if;
 if exists(select 1 from public.videos) then raise exception 'Video leak A -> B'; end if;
 if exists(select 1 from public.packing_sessions) then raise exception 'Session leak A -> B'; end if;
 if exists(select 1 from storage.objects where bucket_id='packing-videos') then raise exception 'Object leak A -> B'; end if;
 if exists(select 1 from public.profiles where shop_id='10000000-0000-4000-8000-000000000002') then raise exception 'Profile leak'; end if;
 begin
   perform public.confirm_video('20000000-0000-4000-8000-000000000002');
   raise exception 'Cross-shop confirmation allowed';
 exception when insufficient_privilege then null; end;
 begin
   insert into storage.objects(bucket_id,name) values ('packing-videos','10000000-0000-4000-8000-000000000002/evil.mp4');
   raise exception 'Cross-shop upload allowed';
 exception when insufficient_privilege then null; end;
 begin
   update public.profiles set role='owner' where id=auth.uid();
   raise exception 'Direct role edit allowed';
 exception when insufficient_privilege then null; end;
 begin
   perform public.prepare_video('20000000-0000-4000-8000-000000000002','TEST-B','2026-10-29T00:00:00Z',1000,'complete','video/mp4',10);
   raise exception 'Cross-shop metadata allowed';
 exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000003","session_id":"30000000-0000-4000-8000-000000000003","role":"authenticated"}',true);
select public.prepare_video('20000000-0000-4000-8000-000000000001','TEST-A','2026-10-29T00:00:00Z',1000,'complete','video/mp4',10);
select public.prepare_video('20000000-0000-4000-8000-000000000001','TEST-A','2026-10-29T00:00:00Z',1000,'complete','video/mp4',10);
do $$ begin
 if (select count(*) from public.videos) <> 1 then raise exception 'Retry duplicates'; end if;
 if public.confirm_video('20000000-0000-4000-8000-000000000001') then raise exception 'Confirmed missing file'; end if;
 if public.confirm_shipment('TEST-A') is distinct from 'completed' then raise exception 'Completed shipment changed'; end if;
 if public.confirm_shipment('TEST-B') is distinct from 'pending' then raise exception 'Failed to add same code in own shop'; end if;
 perform public.confirm_shipment('TEST-B');
 if (select count(*) from public.shipments where tracking_code='TEST-B' and shop_id='10000000-0000-4000-8000-000000000001') <> 1 then
   raise exception 'Duplicate or wrong shop';
 end if;
 begin
   perform public.confirm_shipment('INVALID CODE');
   raise exception 'Accepted malformed shipment';
 exception when invalid_parameter_value then null; end;
 begin
   insert into public.shipments(shop_id,tracking_code) values ('10000000-0000-4000-8000-000000000001','UNAUTHORIZED');
   raise exception 'Employee imported shipments';
 exception when insufficient_privilege then null; end;
 begin
   perform public.set_employee_active('00000000-0000-4000-8000-000000000003',false);
   raise exception 'Employee changed membership';
 exception when insufficient_privilege then null; end;
end $$;
insert into storage.objects(bucket_id,name,metadata) values ('packing-videos',
 '10000000-0000-4000-8000-000000000001/00000000-0000-4000-8000-000000000003/20000000-0000-4000-8000-000000000001.mp4',
 '{"size":9,"mimetype":"video/mp4"}');
do $$ begin
 if public.confirm_video('20000000-0000-4000-8000-000000000001') then raise exception 'Confirmed wrong size'; end if;
 update storage.objects set metadata='{"size":10}' where bucket_id='packing-videos';
 if found then raise exception 'Original overwrite allowed'; end if;
 begin
   delete from storage.objects where bucket_id='packing-videos';
   if found then raise exception 'Original deletion allowed'; end if;
 exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000001","session_id":"30000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
select public.set_employee_active('00000000-0000-4000-8000-000000000003',false);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000003","session_id":"30000000-0000-4000-8000-000000000003","role":"authenticated"}',true);
do $$ begin
 if exists(select 1 from public.videos) or exists(select 1 from storage.objects where bucket_id='packing-videos') then raise exception 'Inactive member access'; end if;
 begin
   perform public.confirm_shipment('TEST-LOCKED');
   raise exception 'Locked employee created shipment';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ begin
 if has_function_privilege('anon','public.confirm_shipment(text)','execute')
    or has_function_privilege('anon','private.confirm_shipment(text)','execute') then
   raise exception 'Anonymous shipment confirmation';
 end if;
end $$;
set local role anon;
do $$ begin
 begin
   perform * from public.videos;
   raise exception 'Anonymous data access';
 exception when insufficient_privilege then null; end;
 begin
   perform public.confirm_video('20000000-0000-4000-8000-000000000001');
   raise exception 'Anonymous RPC access';
 exception when insufficient_privilege then null; end;
end $$;
rollback;
select 'PASS: shipment confirmation, tenant isolation, membership, grants, immutable originals, retry, cloud confirmation' as result;

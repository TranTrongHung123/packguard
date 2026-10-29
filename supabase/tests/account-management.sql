begin;
set constraints all immediate;
insert into auth.users(id,email,encrypted_password,raw_app_meta_data) values
 ('41000000-0000-4000-8000-000000000001','test.owner@accounts.packguard.invalid','not-a-real-hash',
 '{"packguard_provision":{"kind":"owner","username":"test.owner","shop_name":"TEST ACCOUNT FLOW","employee_code":"OWNER"}}');
insert into auth.sessions(id,user_id,created_at) values
 ('42000000-0000-4000-8000-000000000001','41000000-0000-4000-8000-000000000001',now());
insert into auth.users(id,email,encrypted_password,raw_app_meta_data) values
 ('41000000-0000-4000-8000-000000000002','test.staff@accounts.packguard.invalid','not-a-real-hash',
 '{"packguard_provision":{"kind":"employee","username":"test.staff","employee_code":"STAFF","actor_id":"41000000-0000-4000-8000-000000000001","actor_session_id":"42000000-0000-4000-8000-000000000001","proof_session_id":"42000000-0000-4000-8000-000000000001"}}');
insert into auth.sessions(id,user_id,created_at) values
 ('42000000-0000-4000-8000-000000000002','41000000-0000-4000-8000-000000000002',now()),
 ('42000000-0000-4000-8000-000000000003','41000000-0000-4000-8000-000000000002',now());
insert into public.shipments(shop_id,tracking_code) select shop_id,'TEST-PASSWORD' from public.profiles where id='41000000-0000-4000-8000-000000000001';
-- A public sign-up cannot grant itself a shop through user-editable metadata.
insert into auth.users(id,raw_user_meta_data) values ('41000000-0000-4000-8000-000000000004',
 '{"packguard_provision":{"kind":"owner","username":"fake.owner","shop_name":"FAKE","employee_code":"OWNER"}}');
do $$ begin
  if exists(select 1 from public.profiles where id='41000000-0000-4000-8000-000000000004') then raise exception 'Untrusted metadata provisioned owner'; end if;
  if not public.account_rate_limit('test-sql-rate',1,60) or public.account_rate_limit('test-sql-rate',1,60) then raise exception 'Rate limit failed'; end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"41000000-0000-4000-8000-000000000002","session_id":"42000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
do $$ begin
  if not (select must_change_password from public.profiles where id=auth.uid()) then raise exception 'Temporary password flag missing'; end if;
  if exists(select 1 from public.shipments) or exists(select 1 from public.shops) then raise exception 'Temporary password data access'; end if;
  begin
    perform public.prepare_video('43000000-0000-4000-8000-000000000001','TEST-PASSWORD',now(),1000,'complete','video/mp4',10);
    raise exception 'Temporary password RPC allowed';
  exception when insufficient_privilege then null; end;
  begin
    update public.profiles set must_change_password=false where id=auth.uid();
    raise exception 'Client cleared password flag';
  exception when insufficient_privilege then null; end;
  begin
    perform public.account_rate_limit('test-sql-rate',999999,1);
    raise exception 'Client manipulated rate limit';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ begin
  begin
    update auth.users set encrypted_password='bypass-hash' where id='41000000-0000-4000-8000-000000000002';
    raise exception 'Direct Auth update bypassed password flow';
  exception when insufficient_privilege then null; end;
end $$;
set constraints all deferred;
update auth.users set encrypted_password='changed-hash' where id='41000000-0000-4000-8000-000000000002';
-- Model GoTrue deleting sessions before updating metadata.
delete from auth.sessions where user_id='41000000-0000-4000-8000-000000000002';
update auth.users set raw_app_meta_data=raw_app_meta_data ||
 '{"packguard_password":{"kind":"change","nonce":"change-1","expected_nonce":"","actor_id":"41000000-0000-4000-8000-000000000002","actor_session_id":"42000000-0000-4000-8000-000000000002","proof_session_id":"42000000-0000-4000-8000-000000000003"}}'
where id='41000000-0000-4000-8000-000000000002';
set constraints all immediate;
do $$ begin
 if exists(select 1 from private.password_session_snapshots) then raise exception 'Session snapshot survived commit guard'; end if;
 if (select must_change_password from public.profiles where id='41000000-0000-4000-8000-000000000002') then raise exception 'Change did not clear temporary flag'; end if;
 if exists(select 1 from auth.sessions where user_id='41000000-0000-4000-8000-000000000002') then raise exception 'Old sessions survived password change'; end if;
end $$;
set local role authenticated;
do $$ begin
 if exists(select 1 from public.profiles) or exists(select 1 from public.shipments) then raise exception 'Old JWT retained access'; end if;
end $$;
reset role;
insert into auth.sessions(id,user_id,created_at) values ('42000000-0000-4000-8000-000000000004','41000000-0000-4000-8000-000000000002',now());
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"41000000-0000-4000-8000-000000000002","session_id":"42000000-0000-4000-8000-000000000004","role":"authenticated"}',true);
do $$ begin
 if not exists(select 1 from public.shipments) then raise exception 'Fresh permanent-password session denied'; end if;
end $$;
reset role;
update auth.users set encrypted_password='reset-hash', raw_app_meta_data=raw_app_meta_data ||
 '{"packguard_password":{"kind":"reset","nonce":"reset-2","expected_nonce":"change-1","actor_id":"41000000-0000-4000-8000-000000000001","actor_session_id":"42000000-0000-4000-8000-000000000001","proof_session_id":"42000000-0000-4000-8000-000000000001"}}'
where id='41000000-0000-4000-8000-000000000002';
do $$ begin
 if not (select must_change_password from public.profiles where id='41000000-0000-4000-8000-000000000002') then raise exception 'Reset did not force change'; end if;
 if exists(select 1 from auth.sessions where user_id='41000000-0000-4000-8000-000000000002') then raise exception 'Reset did not revoke sessions'; end if;
 begin
   update auth.users set encrypted_password='racing-hash',raw_app_meta_data=raw_app_meta_data ||
    '{"packguard_password":{"kind":"reset","nonce":"race-3","expected_nonce":"change-1","actor_id":"41000000-0000-4000-8000-000000000001","actor_session_id":"42000000-0000-4000-8000-000000000001","proof_session_id":"42000000-0000-4000-8000-000000000001"}}'
    where id='41000000-0000-4000-8000-000000000002';
   raise exception 'Concurrent stale password write allowed';
 exception when insufficient_privilege then null; end;
end $$;
rollback;
select 'PASS: atomic provisioning, untrusted metadata, forced password change, session revocation, stale operation and rate limits' as result;

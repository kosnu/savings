begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();

insert into auth.users (id,email) values
 ('23910000-0000-0000-0000-000000000001','mcp-owner@example.com'),
 ('23910000-0000-0000-0000-000000000002','mcp-other@example.com');
insert into public.users (auth_user_id,email,name) values
 ('23910000-0000-0000-0000-000000000001','mcp-owner@example.com','owner'),
 ('23910000-0000-0000-0000-000000000002','mcp-other@example.com','other');
select set_config('request.jwt.claims','{"sub":"23910000-0000-0000-0000-000000000001"}',true);
set local role authenticated;
select lives_ok($$select public.register_mcp_connection('owner-a','client-a','App A',array['household:read'])$$,'register own connection');
select lives_ok($$select public.register_mcp_connection('owner-b','client-b','App B',array['payments:create'])$$,'register separate app');
select is((select count(*) from public.list_mcp_connections()),2::bigint,'lists two own grants');
select ok(public.is_mcp_connection_active('owner-a',array['household:read']),'approved scope is active');
select ok(not public.is_mcp_connection_active('owner-a',array['payments:create']),'unapproved scope is inactive');
reset role;
select set_config('request.jwt.claims','{"sub":"23910000-0000-0000-0000-000000000002"}',true);
set local role authenticated;
select is((select count(*) from public.list_mcp_connections()),0::bigint,'other account cannot list owner grants');
select ok(not public.revoke_mcp_connection('owner-a'),'other account cannot revoke');
select ok(not public.is_mcp_connection_active('owner-a',array['household:read']),'other account cannot use grant');
reset role;
select set_config('request.jwt.claims','{"sub":"23910000-0000-0000-0000-000000000001"}',true);
set local role authenticated;
select ok(public.revoke_mcp_connection('owner-a'),'owner revokes');
select ok(not public.is_mcp_connection_active('owner-a',array['household:read']),'revoked grant immediately inactive');
select ok(public.is_mcp_connection_active('owner-b',array['payments:create']),'other connection unchanged');
select ok(public.revoke_mcp_connection('owner-a'),'retry revoke is idempotent');
select throws_ok($$select public.register_mcp_connection('owner-a','client-a','App A',array['household:read'])$$,'23505',null,'cannot restore revoked grant ID');
select lives_ok($$select public.register_mcp_connection('owner-a-new','client-a','App A',array['household:read','payments:create'])$$,'reauthorization creates a new grant');
select ok(public.is_mcp_connection_active('owner-a-new',array['payments:create']),'new grant has newly approved scope');
reset role;
select ok(not has_table_privilege('authenticated','private.mcp_connections','SELECT'),'direct access denied');
select ok(not has_function_privilege('anon','public.list_mcp_connections()','EXECUTE'),'anonymous cannot list');
select ok(not has_function_privilege('anon','public.revoke_mcp_connection(text)','EXECUTE'),'anonymous cannot revoke');
update private.mcp_connections set expires_at = now() - interval '1 minute' where grant_id = 'owner-a-new';
set local role authenticated;
select ok(not public.is_mcp_connection_active('owner-a-new',array['household:read']),'expired grant inactive');
select is((select count(*) from public.list_mcp_connections()),1::bigint,'expired and revoked grants excluded');
reset role;
select * from finish();
rollback;

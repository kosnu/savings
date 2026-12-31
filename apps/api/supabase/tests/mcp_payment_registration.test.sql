begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();

insert into auth.users (id,email) values
 ('23930000-0000-0000-0000-000000000001','mcp-payment-owner@example.com'),
 ('23930000-0000-0000-0000-000000000002','mcp-payment-other@example.com');
insert into public.users (auth_user_id,email,name) values
 ('23930000-0000-0000-0000-000000000001','mcp-payment-owner@example.com','owner'),
 ('23930000-0000-0000-0000-000000000002','mcp-payment-other@example.com','other');
create temp table payment_owner_book as select b.book_id from public.book_members b join public.users u on u.id=b.user_id where u.email='mcp-payment-owner@example.com';
create temp table payment_other_book as select b.book_id from public.book_members b join public.users u on u.id=b.user_id where u.email='mcp-payment-other@example.com';
insert into public.categories (book_id,name) select book_id,'MCP food' from payment_owner_book;
insert into public.categories (book_id,name) select book_id,'MCP other food' from payment_other_book;
create temp table payment_owner_category as select id from public.categories where name='MCP food';
create temp table payment_other_category as select id from public.categories where name='MCP other food';
grant select on payment_owner_book,payment_other_book,payment_owner_category,payment_other_category to authenticated;
select set_config('request.jwt.claims','{"sub":"23930000-0000-0000-0000-000000000001"}',true);
set local role authenticated;
select public.register_mcp_connection('payment-owner','payment-owner','App',array['payments:create']);
select public.register_mcp_connection('payment-read','payment-read','Read only',array['household:read']);
select throws_ok($$select public.prepare_mcp_payment('payment-read',(select book_id from payment_owner_book),'2026-12-31',850,null,null)$$,'42501','Connection is unavailable.','read-only grant cannot prepare a payment');
select throws_ok($$select public.prepare_mcp_payment('payment-owner',(select book_id from payment_other_book),'2026-12-31',850,null,null)$$,'42501','Book is unavailable.','other book cannot be prepared');
select throws_ok($$select public.prepare_mcp_payment('payment-owner',(select book_id from payment_owner_book),'2026-12-31',850,(select id from payment_other_category),null)$$,'42501','Category is unavailable.','other book category cannot be prepared');
select set_config('test.mcp_payment_id',public.prepare_mcp_payment('payment-owner',(select book_id from payment_owner_book),'2026-12-31',850,(select id from payment_owner_category),'Lunch')->>'operation_id',true);
select is((select count(*) from public.payments where book_id=(select book_id from payment_owner_book)),0::bigint,'preparing does not record a payment');
select throws_ok($$select public.confirm_mcp_payment('payment-owner',current_setting('test.mcp_payment_id')::uuid,(select book_id from payment_owner_book),'2026-12-31',851,(select id from payment_owner_category),'Lunch')$$,'22023','Payment details changed; prepare a new confirmation.','changed amount needs a different confirmation');
select set_config('test.mcp_payment_result',public.confirm_mcp_payment('payment-owner',current_setting('test.mcp_payment_id')::uuid,(select book_id from payment_owner_book),'2026-12-31',850,(select id from payment_owner_category),'Lunch')::text,true);
select is(public.confirm_mcp_payment('payment-owner',current_setting('test.mcp_payment_id')::uuid,(select book_id from payment_owner_book),'2026-12-31',850,(select id from payment_owner_category),'Lunch'),current_setting('test.mcp_payment_result')::bigint,'retry returns the same payment ID');
select is((select count(*) from public.payments where book_id=(select book_id from payment_owner_book)),1::bigint,'one matching payment was recorded');
select set_config('test.mcp_payment_cancel',public.prepare_mcp_payment('payment-owner',(select book_id from payment_owner_book),'2026-12-31',850,null,null)->>'operation_id',true);
select ok(public.cancel_mcp_payment('payment-owner',current_setting('test.mcp_payment_cancel')::uuid),'cancellation invalidates prepared operation');
select throws_ok($$select public.confirm_mcp_payment('payment-owner',current_setting('test.mcp_payment_cancel')::uuid,(select book_id from payment_owner_book),'2026-12-31',850,null,null)$$,'22023','Payment confirmation is unavailable.','cancelled operation cannot save');
select set_config('test.mcp_payment_expired',public.prepare_mcp_payment('payment-owner',(select book_id from payment_owner_book),'2026-12-31',850,null,null)->>'operation_id',true);
reset role;
update private.mcp_payment_requests set expires_at=clock_timestamp()-interval '1 minute' where operation_id=current_setting('test.mcp_payment_expired')::uuid;
set local role authenticated;
select throws_ok($$select public.confirm_mcp_payment('payment-owner',current_setting('test.mcp_payment_expired')::uuid,(select book_id from payment_owner_book),'2026-12-31',850,null,null)$$,'22023','Payment confirmation has expired.','expired operation requires re-preparation');
reset role;
insert into public.book_members (book_id,user_id,is_default)
  select b.book_id,u.id,false from payment_other_book b cross join public.users u where u.email='mcp-payment-owner@example.com';
set local role authenticated;
select set_config('test.mcp_payment_membership',public.prepare_mcp_payment('payment-owner',(select book_id from payment_other_book),'2026-12-31',850,null,null)->>'operation_id',true);
reset role;
delete from public.book_members m where m.book_id=(select book_id from payment_other_book)
  and m.user_id=(select id from public.users where email='mcp-payment-owner@example.com');
set local role authenticated;
select throws_ok($$select public.confirm_mcp_payment('payment-owner',current_setting('test.mcp_payment_membership')::uuid,(select book_id from payment_other_book),'2026-12-31',850,null,null)$$,'42501','Book is unavailable.','removed membership cannot save a prepared payment');
select set_config('test.mcp_payment_revoked',public.prepare_mcp_payment('payment-owner',(select book_id from payment_owner_book),'2026-12-31',850,null,null)->>'operation_id',true);
select ok(public.revoke_mcp_connection('payment-owner'),'owner revokes before registration');
select throws_ok($$select public.confirm_mcp_payment('payment-owner',current_setting('test.mcp_payment_revoked')::uuid,(select book_id from payment_owner_book),'2026-12-31',850,null,null)$$,'42501','Connection is unavailable.','revoked grant cannot save a prepared payment');
select is((select count(*) from public.payments where book_id=(select book_id from payment_owner_book)),1::bigint,'failed and cancelled operations did not save');
reset role;
select ok(not has_table_privilege('authenticated','private.mcp_payment_requests','SELECT'),'proposal ledger is not publicly readable');
select * from finish();
rollback;

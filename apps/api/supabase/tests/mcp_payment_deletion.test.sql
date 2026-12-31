begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();

insert into auth.users (id,email) values
 ('24170000-0000-0000-0000-000000000001','mcp-delete-owner@example.com'),
 ('24170000-0000-0000-0000-000000000002','mcp-delete-other@example.com');
insert into public.users (auth_user_id,email,name) values
 ('24170000-0000-0000-0000-000000000001','mcp-delete-owner@example.com','owner'),
 ('24170000-0000-0000-0000-000000000002','mcp-delete-other@example.com','other');
create temp table delete_owner_book as select b.book_id from public.book_members b join public.users u on u.id=b.user_id where u.email='mcp-delete-owner@example.com';
create temp table delete_other_book as select b.book_id from public.book_members b join public.users u on u.id=b.user_id where u.email='mcp-delete-other@example.com';
insert into public.payments (book_id,date,amount,note)
  select book_id,'2026-12-31'::date,850,'Lunch' from delete_owner_book
  union all select book_id,'2026-12-31'::date,850,'Lunch' from delete_owner_book
  union all select book_id,'2026-12-31'::date,850,'Lunch' from delete_other_book;
create temp table delete_fixture as
  select p.id,p.book_id from public.payments p
  where p.book_id in (select book_id from delete_owner_book union select book_id from delete_other_book);
grant select on delete_owner_book,delete_other_book,delete_fixture to authenticated;
select set_config('test.delete_id',(select min(id)::text from delete_fixture where book_id=(select book_id from delete_owner_book)),true);
select set_config('test.delete_sibling',(select max(id)::text from delete_fixture where book_id=(select book_id from delete_owner_book)),true);
select set_config('test.delete_other',(select id::text from delete_fixture where book_id=(select book_id from delete_other_book)),true);
select set_config('request.jwt.claims','{"sub":"24170000-0000-0000-0000-000000000001"}',true);
set local role authenticated;

select public.register_mcp_connection('delete-owner','delete-owner','Deletion',array['payments:delete']);
select public.register_mcp_connection('delete-old','delete-old','Old app',array['household:read','payments:create']);
select public.register_mcp_connection('delete-all','delete-all','All operations',array['household:read','payments:create','payments:update','payments:delete']);
select ok(public.is_mcp_connection_active('delete-all',array['household:read','payments:create','payments:update','payments:delete']),'combined grant retains all four scopes');
select public.register_mcp_connection('delete-update-only','delete-update-only','Update only',array['payments:update']);
select throws_ok($$select public.prepare_mcp_payment_deletion('delete-update-only',(select book_id from delete_owner_book),current_setting('test.delete_id')::bigint)$$,'42501','Connection is unavailable.','update-only grant cannot delete');
select ok(not public.is_mcp_connection_active('delete-old',array['payments:delete']),'old grant cannot gain the new scope');
select throws_ok($$select public.prepare_mcp_payment_deletion('delete-old',(select book_id from delete_owner_book),current_setting('test.delete_id')::bigint)$$,'42501','Connection is unavailable.','read/create grant cannot prepare deletion');
select throws_ok($$select public.prepare_mcp_payment_deletion('delete-owner',(select book_id from delete_other_book),current_setting('test.delete_other')::bigint)$$,'42501','Book is unavailable.','other book cannot be prepared');
select throws_ok($$select public.prepare_mcp_payment_deletion('delete-owner',(select book_id from delete_owner_book),current_setting('test.delete_other')::bigint)$$,'22023','Payment is unavailable.','other payment ID cannot be prepared through an accessible book');
select set_config('test.delete_prepare',public.prepare_mcp_payment_deletion('delete-owner',(select book_id from delete_owner_book),current_setting('test.delete_id')::bigint)::text,true);
select is((current_setting('test.delete_prepare')::jsonb #>> '{payment,id}')::bigint,current_setting('test.delete_id')::bigint,'preparation identifies exact payment');
select is(current_setting('test.delete_prepare')::jsonb #>> '{payment,note}','Lunch','preparation displays exact note');
select is((select count(*) from public.payments where book_id=(select book_id from delete_owner_book)),2::bigint,'preparation does not delete a payment');
select throws_ok($$select public.confirm_mcp_payment_deletion('delete-owner',(current_setting('test.delete_prepare')::jsonb->>'operationId')::uuid,(select book_id from delete_owner_book),current_setting('test.delete_sibling')::bigint)$$,'22023','Payment deletion confirmation is unavailable.','confirmation cannot switch to a different same-value payment');
select throws_ok($$select public.confirm_mcp_payment_deletion('delete-old',(current_setting('test.delete_prepare')::jsonb->>'operationId')::uuid,(select book_id from delete_owner_book),current_setting('test.delete_id')::bigint)$$,'42501','Connection is unavailable.','old grant cannot confirm deletion');
select is(public.confirm_mcp_payment_deletion('delete-owner',(current_setting('test.delete_prepare')::jsonb->>'operationId')::uuid,(select book_id from delete_owner_book),current_setting('test.delete_id')::bigint),current_setting('test.delete_id')::bigint,'delete returns the requested payment ID');
select is(public.confirm_mcp_payment_deletion('delete-owner',(current_setting('test.delete_prepare')::jsonb->>'operationId')::uuid,(select book_id from delete_owner_book),current_setting('test.delete_id')::bigint),current_setting('test.delete_id')::bigint,'retry returns the same result');
select is((select count(*) from public.payments where book_id=(select book_id from delete_owner_book)),1::bigint,'exactly one payment was deleted');
select ok(exists(select 1 from public.payments where id=current_setting('test.delete_sibling')::bigint),'same-value sibling remains');
select is((select sum(amount)::bigint from public.payments where book_id=(select book_id from delete_owner_book)),850::bigint,'spending reflects the deletion');
select throws_ok($$select public.prepare_mcp_payment_deletion('delete-owner',(select book_id from delete_owner_book),current_setting('test.delete_id')::bigint)$$,'22023','Payment is unavailable.','already deleted payment is not prepared again');
select set_config('test.delete_cancel',public.prepare_mcp_payment_deletion('delete-owner',(select book_id from delete_owner_book),current_setting('test.delete_sibling')::bigint)->>'operationId',true);
select ok(public.cancel_mcp_payment_deletion('delete-owner',current_setting('test.delete_cancel')::uuid),'cancels pending operation');
select throws_ok($$select public.confirm_mcp_payment_deletion('delete-owner',current_setting('test.delete_cancel')::uuid,(select book_id from delete_owner_book),current_setting('test.delete_sibling')::bigint)$$,'22023','Payment deletion confirmation is unavailable.','cancelled operation cannot delete');
select set_config('test.delete_stale',public.prepare_mcp_payment_deletion('delete-owner',(select book_id from delete_owner_book),current_setting('test.delete_sibling')::bigint)->>'operationId',true);
update public.payments set note = 'Changed lunch' where id=current_setting('test.delete_sibling')::bigint;
select throws_ok($$select public.confirm_mcp_payment_deletion('delete-owner',current_setting('test.delete_stale')::uuid,(select book_id from delete_owner_book),current_setting('test.delete_sibling')::bigint)$$,'22023','Payment changed or is unavailable; prepare a new confirmation.','payment changed by Web cannot be deleted with old approval');
select set_config('test.delete_expired',public.prepare_mcp_payment_deletion('delete-owner',(select book_id from delete_owner_book),current_setting('test.delete_sibling')::bigint)->>'operationId',true);
reset role;
update private.mcp_payment_deletion_requests set expires_at=clock_timestamp()-interval '1 minute' where operation_id=current_setting('test.delete_expired')::uuid;
set local role authenticated;
select throws_ok($$select public.confirm_mcp_payment_deletion('delete-owner',current_setting('test.delete_expired')::uuid,(select book_id from delete_owner_book),current_setting('test.delete_sibling')::bigint)$$,'22023','Payment deletion confirmation has expired.','expired approval cannot delete');
reset role;
insert into public.book_members (book_id,user_id,is_default)
  select b.book_id,u.id,false from delete_other_book b cross join public.users u where u.email='mcp-delete-owner@example.com';
set local role authenticated;
select set_config('test.delete_membership',public.prepare_mcp_payment_deletion('delete-owner',(select book_id from delete_other_book),current_setting('test.delete_other')::bigint)->>'operationId',true);
reset role;
delete from public.book_members m where m.book_id=(select book_id from delete_other_book)
  and m.user_id=(select id from public.users where email='mcp-delete-owner@example.com');
set local role authenticated;
select throws_ok($$select public.confirm_mcp_payment_deletion('delete-owner',current_setting('test.delete_membership')::uuid,(select book_id from delete_other_book),current_setting('test.delete_other')::bigint)$$,'42501','Book is unavailable.','removed membership cannot delete the prepared payment');
select set_config('test.delete_revoked',public.prepare_mcp_payment_deletion('delete-owner',(select book_id from delete_owner_book),current_setting('test.delete_sibling')::bigint)->>'operationId',true);
select ok(public.revoke_mcp_connection('delete-owner'),'owner revokes deletion grant');
select throws_ok($$select public.confirm_mcp_payment_deletion('delete-owner',current_setting('test.delete_revoked')::uuid,(select book_id from delete_owner_book),current_setting('test.delete_sibling')::bigint)$$,'42501','Connection is unavailable.','revoked grant cannot delete');
select ok(exists(select 1 from public.payments where id=current_setting('test.delete_sibling')::bigint),'failed operations leave sibling untouched');
reset role;
select set_config('request.jwt.claims','{"sub":"24170000-0000-0000-0000-000000000002"}',true);
set local role authenticated;
select throws_ok($$select public.confirm_mcp_payment_deletion('delete-owner',current_setting('test.delete_membership')::uuid,(select book_id from delete_other_book),current_setting('test.delete_other')::bigint)$$,'42501','Connection is unavailable.','other actor cannot use grant to confirm deletion');
select ok(exists(select 1 from public.payments where id=current_setting('test.delete_other')::bigint),'other actor payment remains untouched');
reset role;
select ok(not has_table_privilege('authenticated','private.mcp_payment_deletion_requests','SELECT'),'proposal ledger is not publicly readable');
select * from finish();
rollback;

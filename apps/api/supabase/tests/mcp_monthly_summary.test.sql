begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();

insert into auth.users (id,email) values
 ('23940000-0000-0000-0000-000000000001','mcp-summary-owner@example.com'),
 ('23940000-0000-0000-0000-000000000002','mcp-summary-other@example.com');
insert into public.users (auth_user_id,email,name) values
 ('23940000-0000-0000-0000-000000000001','mcp-summary-owner@example.com','owner'),
 ('23940000-0000-0000-0000-000000000002','mcp-summary-other@example.com','other');
create temp table summary_books as
  select u.auth_user_id, u.id user_id, m.book_id from public.users u
  join public.book_members m on m.user_id = u.id where u.email like 'mcp-summary-%@example.com';
grant select on summary_books to authenticated;
insert into public.monthly_budgets (book_id,effective_from,status,amount)
select book_id,d::date,s,a from summary_books
cross join (values ('2028-01-01','amount',1500),('2028-03-01','none',null),('2028-05-01','amount',0)) as budget(d,s,a)
where auth_user_id='23940000-0000-0000-0000-000000000001';
insert into public.payments (book_id,date,amount)
select book_id,d::date,a from summary_books
cross join (values ('2028-01-31',200),('2028-02-01',100),('2028-02-29',200),('2028-03-01',300),('2028-05-01',50)) as payment(d,a)
where auth_user_id='23940000-0000-0000-0000-000000000001';
insert into public.payments (book_id,date,amount)
select book_id,'2028-02-29',800 from summary_books where auth_user_id='23940000-0000-0000-0000-000000000002';

select set_config('request.jwt.claims','{"sub":"23940000-0000-0000-0000-000000000001"}',true);
set local role authenticated;
select is(public.get_mcp_monthly_summary(public.get_authenticated_default_book_id(),'2027-12-01')->>'budgetStatus','unset','予算開始前は未設定');
select is((public.get_mcp_monthly_summary(public.get_authenticated_default_book_id(),'2027-12-01')->>'totalExpenditures')::numeric,0::numeric,'支払いのない月は支出ゼロ');
select is(public.get_mcp_monthly_summary(public.get_authenticated_default_book_id(),'2027-12-01')->>'remainingAmount',null::text,'未設定時の残額はnull');
select is((public.get_mcp_monthly_summary(public.get_authenticated_default_book_id(),'2028-02-01')->>'budgetAmount')::numeric,(public.get_effective_monthly_budget('2028-02-01')#>>'{monthly_budget,amount}')::numeric,'引き継いだ予算はWebと一致');
select is((public.get_mcp_monthly_summary(public.get_authenticated_default_book_id(),'2028-02-01')->>'totalExpenditures')::numeric,public.get_monthly_total_amount('2028-02'),'閏月全体の支出はWebと一致');
select is((public.get_mcp_monthly_summary(public.get_authenticated_default_book_id(),'2028-02-01')->>'totalExpenditures')::numeric,300::numeric,'月初と閏日を含み前月翌月を除く');
select is((public.get_mcp_monthly_summary(public.get_authenticated_default_book_id(),'2028-02-01')->>'remainingAmount')::numeric,1200::numeric,'予算から支出を差し引く');
select is(public.get_mcp_monthly_summary(public.get_authenticated_default_book_id(),'2028-04-01')->>'budgetStatus','none','予算なしは次月に引き継ぐ');
select is(public.get_mcp_monthly_summary(public.get_authenticated_default_book_id(),'2028-04-01')->>'budgetAmount',null::text,'予算なしの金額はnull');
select is(public.get_mcp_monthly_summary(public.get_authenticated_default_book_id(),'2028-04-01')->>'remainingAmount',null::text,'予算なしの残額はnull');
select is(public.get_mcp_monthly_summary(public.get_authenticated_default_book_id(),'2028-05-01')->>'budgetStatus','amount','ゼロ予算は金額あり');
select is((public.get_mcp_monthly_summary(public.get_authenticated_default_book_id(),'2028-05-01')->>'budgetAmount')::numeric,0::numeric,'ゼロ予算をそのまま返す');
select is((public.get_mcp_monthly_summary(public.get_authenticated_default_book_id(),'2028-05-01')->>'remainingAmount')::numeric,-50::numeric,'超過は負の残額');
select throws_ok($$select public.get_mcp_monthly_summary((select book_id from summary_books where auth_user_id='23940000-0000-0000-0000-000000000002'),'2028-02-01')$$,'42501','Book is unavailable.','権限外帳簿はゼロを返さない');
select throws_ok($$select public.get_mcp_monthly_summary(public.get_authenticated_default_book_id(),'2028-02-02')$$,'22023','Specify the first day of the month.','不正な対象月は拒否');
reset role;
insert into public.book_members (book_id,user_id,is_default)
select other.book_id, owner.user_id,false from summary_books other cross join summary_books owner
where other.auth_user_id='23940000-0000-0000-0000-000000000002' and owner.auth_user_id='23940000-0000-0000-0000-000000000001';
set local role authenticated;
select is((public.get_mcp_monthly_summary(public.get_authenticated_default_book_id(),'2028-02-01')->>'totalExpenditures')::numeric,300::numeric,'所属していても別帳簿は含まない');
select is((public.get_mcp_monthly_summary((select book_id from summary_books where auth_user_id='23940000-0000-0000-0000-000000000002'),'2028-02-01')->>'totalExpenditures')::numeric,800::numeric,'指定された別の所属帳簿を集計');
reset role;
select ok(not has_function_privilege('anon','public.get_mcp_monthly_summary(bigint,date)','EXECUTE'),'匿名実行不可');
select * from finish();
rollback;

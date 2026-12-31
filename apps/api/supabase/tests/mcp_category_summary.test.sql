begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();

insert into auth.users (id,email) values
 ('23950000-0000-0000-0000-000000000001','mcp-category-owner@example.com'),
 ('23950000-0000-0000-0000-000000000002','mcp-category-other@example.com');
insert into public.users (auth_user_id,email,name) values
 ('23950000-0000-0000-0000-000000000001','mcp-category-owner@example.com','owner'),
 ('23950000-0000-0000-0000-000000000002','mcp-category-other@example.com','other');
create temp table summary_books as
  select u.auth_user_id, u.id user_id, m.book_id from public.users u
  join public.book_members m on m.user_id=u.id where u.email like 'mcp-category-%@example.com';
grant select on summary_books to authenticated;
insert into public.categories (book_id,name,emoji)
select book_id,name,emoji from summary_books cross join (values ('Food','🍚'),('Idle',null),('Unset',null)) as c(name,emoji)
where auth_user_id='23950000-0000-0000-0000-000000000001';
insert into public.categories (book_id,name)
select book_id,'Food' from summary_books where auth_user_id='23950000-0000-0000-0000-000000000002';
insert into public.category_budgets (book_id,category_id,effective_from,status,amount)
select c.book_id,c.id,b.d::date,b.s,b.a from public.categories c
join summary_books sb on sb.book_id=c.book_id
join (values ('Food','2028-01-01','amount',500),('Food','2028-03-01','none',null),('Food','2028-05-01','amount',0),('Idle','2028-01-01','amount',1000)) as b(name,d,s,a) on b.name=c.name
where sb.auth_user_id='23950000-0000-0000-0000-000000000001';
insert into public.payments (book_id,category_id,date,amount)
select sb.book_id,c.id,p.d::date,p.a from summary_books sb
cross join (values ('Food','2028-01-31',10),('Food','2028-02-01',100),('Food','2028-02-29',200),('Food','2028-03-01',400),('Food','2028-05-01',50),(null,'2028-02-14',70),(null,'2028-03-01',30)) as p(name,d,a)
left join public.categories c on c.book_id=sb.book_id and c.name=p.name
where sb.auth_user_id='23950000-0000-0000-0000-000000000001';
insert into public.payments (book_id,category_id,date,amount)
select c.book_id,c.id,'2028-02-29',800 from public.categories c join summary_books sb on sb.book_id=c.book_id where sb.auth_user_id='23950000-0000-0000-0000-000000000002';

-- テストの取得は実RPCの応答を行別に読むだけで、集計を再実装しない。
create function pg_temp.category_row(p_book bigint,p_month date,p_name text) returns jsonb
language sql stable as $$
  select c from jsonb_array_elements(public.get_mcp_category_summary(p_book,p_month)->'categories') c
    where c->>'categoryName' is not distinct from p_name;
$$;
select set_config('request.jwt.claims','{"sub":"23950000-0000-0000-0000-000000000001"}',true);
set local role authenticated;
select is(jsonb_array_length(public.get_mcp_category_summary(public.get_authenticated_default_book_id(),'2028-02-01')->'categories'),4,'支払いなし・未分類を含む全カテゴリ');
select is((pg_temp.category_row(public.get_authenticated_default_book_id(),'2028-02-01','Food')->>'totalAmount')::numeric,300::numeric,'前月・翌月を除き閏日を含む');
select is((pg_temp.category_row(public.get_authenticated_default_book_id(),'2028-02-01','Food')->>'budgetAmount')::numeric,500::numeric,'予算を引き継ぐ');
select is((pg_temp.category_row(public.get_authenticated_default_book_id(),'2028-02-01','Food')->>'budgetDifference')::numeric,200::numeric,'予算との差額');
select is(pg_temp.category_row(public.get_authenticated_default_book_id(),'2028-02-01','Food')->>'categoryEmoji','🍚','アイコンを保持');
select is((pg_temp.category_row(public.get_authenticated_default_book_id(),'2028-02-01','Idle')->>'totalAmount')::numeric,0::numeric,'支払いなしは0円');
select is((pg_temp.category_row(public.get_authenticated_default_book_id(),'2028-02-01','Idle')->>'budgetAmount')::numeric,1000::numeric,'支払いなしでも予算を取得');
select is(pg_temp.category_row(public.get_authenticated_default_book_id(),'2028-02-01','Unset')->>'budgetStatus','unset','未設定を区別');
select is(pg_temp.category_row(public.get_authenticated_default_book_id(),'2028-02-01','Unset')->>'budgetAmount',null::text,'未設定の予算額はnull');
select is((pg_temp.category_row(public.get_authenticated_default_book_id(),'2028-02-01',null)->>'totalAmount')::numeric,70::numeric,'未分類を含む');
select is(pg_temp.category_row(public.get_authenticated_default_book_id(),'2028-02-01',null)->>'kind','uncategorized','未分類を識別');
select is(pg_temp.category_row(public.get_authenticated_default_book_id(),'2028-02-01',null)->>'budgetDifference',null::text,'未分類に予算差額なし');
select is((select sum((c->>'totalAmount')::numeric) from jsonb_array_elements(public.get_mcp_category_summary(public.get_authenticated_default_book_id(),'2028-02-01')->'categories') c),public.get_monthly_total_amount('2028-02'),'カテゴリ別合計はWeb総支出と一致');
select is((select (b->>'amount')::numeric from jsonb_array_elements(public.get_effective_category_budgets('2028-02-01')) b where (b->>'category_id')::bigint=(pg_temp.category_row(public.get_authenticated_default_book_id(),'2028-02-01','Food')->>'categoryId')::bigint),(pg_temp.category_row(public.get_authenticated_default_book_id(),'2028-02-01','Food')->>'budgetAmount')::numeric,'Webの適用予算と一致');
select is(pg_temp.category_row(public.get_authenticated_default_book_id(),'2028-04-01','Food')->>'budgetStatus','none','解除した予算は復活しない');
select is((pg_temp.category_row(public.get_authenticated_default_book_id(),'2028-05-01','Food')->>'budgetAmount')::numeric,0::numeric,'0円予算は金額あり');
select is((pg_temp.category_row(public.get_authenticated_default_book_id(),'2028-05-01','Food')->>'budgetDifference')::numeric,-50::numeric,'超過額の差分');
select throws_ok($$select public.get_mcp_category_summary((select book_id from summary_books where auth_user_id='23950000-0000-0000-0000-000000000002'),'2028-02-01')$$,'42501','Book is unavailable.','権限外帳簿は空内訳を返さない');
select throws_ok($$select public.get_mcp_category_summary(public.get_authenticated_default_book_id(),'2028-02-02')$$,'22023','Specify the first day of the month.','不正な対象月を拒否');
reset role;
insert into public.book_members (book_id,user_id,is_default)
select other.book_id,owner.user_id,false from summary_books other cross join summary_books owner
where other.auth_user_id='23950000-0000-0000-0000-000000000002' and owner.auth_user_id='23950000-0000-0000-0000-000000000001';
set local role authenticated;
select is((pg_temp.category_row(public.get_authenticated_default_book_id(),'2028-02-01','Food')->>'totalAmount')::numeric,300::numeric,'所属していても別帳簿は含まない');
select is((pg_temp.category_row((select book_id from summary_books where auth_user_id='23950000-0000-0000-0000-000000000002'),'2028-02-01','Food')->>'totalAmount')::numeric,800::numeric,'指定された所属帳簿を集計');
reset role;
select ok(not has_function_privilege('anon','public.get_mcp_category_summary(bigint,date)','EXECUTE'),'匿名実行不可');
select * from finish();
rollback;

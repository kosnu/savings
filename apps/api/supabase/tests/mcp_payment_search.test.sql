begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();

insert into auth.users (id,email) values
 ('23960000-0000-0000-0000-000000000001','mcp-search-owner@example.com'),
 ('23960000-0000-0000-0000-000000000002','mcp-search-other@example.com');
insert into public.users (auth_user_id,email,name) values
 ('23960000-0000-0000-0000-000000000001','mcp-search-owner@example.com','owner'),
 ('23960000-0000-0000-0000-000000000002','mcp-search-other@example.com','other');
create temp table search_books as
 select u.auth_user_id, u.id user_id, m.book_id from public.users u
 join public.book_members m on m.user_id=u.id where u.email like 'mcp-search-%@example.com';
grant select on search_books to authenticated;
insert into public.categories(book_id,name)
select book_id,'Food' from search_books;
insert into public.payments(book_id,category_id,date,amount,note)
select sb.book_id,c.id,'2028-02-29',n,'Cafe 100%_' from search_books sb
join public.categories c on c.book_id=sb.book_id
cross join generate_series(1,65) n where sb.auth_user_id='23960000-0000-0000-0000-000000000001';
insert into public.payments(book_id,date,amount,note)
select book_id,d::date,a,n from search_books
cross join (values ('2028-01-31',11,'before'),('2028-02-01',12,'Cafe'),('2028-02-14',13,null),('2028-03-01',14,'after')) p(d,a,n)
where auth_user_id='23960000-0000-0000-0000-000000000001';
insert into public.payments(book_id,date,amount,note)
select book_id,'2028-02-29',99,'Cafe 100%_' from search_books where auth_user_id='23960000-0000-0000-0000-000000000002';

select set_config('request.jwt.claims','{"sub":"23960000-0000-0000-0000-000000000001"}',true);
set local role authenticated;
create temp table search_pages as
with recursive pages(n, result) as (
 select 1,public.search_mcp_payments(public.get_authenticated_default_book_id(),'2028-02-01','2028-02-29',null,false,null,null,null)
 union all
 select n+1,public.search_mcp_payments(public.get_authenticated_default_book_id(),'2028-02-01','2028-02-29',null,false,null,
   (result->'nextCursor'->>'date')::date,(result->'nextCursor'->>'id')::bigint)
 from pages where result->>'nextCursor' is not null and n<5
)
select * from pages;
select is((select array_agg(jsonb_array_length(result->'payments') order by n) from search_pages),array[30,30,7],'最後のページまで取得');
select is((select count(distinct p->>'id') from search_pages cross join lateral jsonb_array_elements(result->'payments') p),67::bigint,'同日65件でも欠落や重複がない');
select is((select array_agg((p->>'id')::bigint order by n, ord) from search_pages cross join lateral jsonb_array_elements(result->'payments') with ordinality as p(p,ord)),
 (select array_agg(id order by date desc,id desc) from public.payments where book_id=public.get_authenticated_default_book_id() and date between '2028-02-01' and '2028-02-29'),'日付・ID降順、期間両端を含む');
select is((select result->'payments'->0->>'categoryName' from search_pages where n=1),'Food','カテゴリ名を取得');
select is((select result->'payments'->0->>'note' from search_pages where n=1),'Cafe 100%_','メモを取得');
select is((select (result->'payments'->0->>'amount')::numeric from search_pages where n=1),65::numeric,'金額を取得');
select is((select result->>'nextCursor' from search_pages where n=3),null::text,'最終ページはカーソルなし');
select is(public.search_mcp_payments(public.get_authenticated_default_book_id(),'2028-02-01','2028-02-29',
 (select id from public.categories where book_id=public.get_authenticated_default_book_id()),false,null,'2028-02-29',
 (select id from public.payments where book_id=public.get_authenticated_default_book_id() and date='2028-02-29' and amount=31))->>'nextCursor',null::text,'ちょうど30件なら続きなし');
select is(jsonb_array_length(public.search_mcp_payments(public.get_authenticated_default_book_id(),'2028-02-01','2028-02-29',null,true,null,null,null)->'payments'),2,'未分類で絞る');
select is(jsonb_array_length(public.search_mcp_payments(public.get_authenticated_default_book_id(),'2028-02-01','2028-02-29',null,false,'cAFE',null,null)->'payments'),30,'メモ部分一致、大文字小文字を区別しない');
select is(jsonb_array_length(public.search_mcp_payments(public.get_authenticated_default_book_id(),'2028-02-01','2028-02-29',null,false,'%_',null,null)->'payments'),30,'ワイルドカードではなく文字列一致');
select is(jsonb_array_length(public.search_mcp_payments(public.get_authenticated_default_book_id(),'2028-02-01','2028-02-29',null,true,'%_',null,null)->'payments'),0,'未分類とメモ条件を両方適用');
select is(jsonb_array_length(public.search_mcp_payments(public.get_authenticated_default_book_id(),'2028-02-01','2028-02-29',(select id from public.categories where book_id=public.get_authenticated_default_book_id()),false,'Cafe',null,null)->'payments'),30,'カテゴリとメモ条件を両方適用');
select is(jsonb_array_length(public.search_mcp_payments(public.get_authenticated_default_book_id(),'2028-02-01','2028-02-29',null,false,'not found',null,null)->'payments'),0,'該当なし');
select throws_ok($$select public.search_mcp_payments((select book_id from search_books where auth_user_id='23960000-0000-0000-0000-000000000002'),'2028-02-01','2028-02-29',null,false,null,null,null)$$,'42501','Book is unavailable.','権限外帳簿を拒否');
select throws_ok($$select public.search_mcp_payments(public.get_authenticated_default_book_id(),'2028-02-29','2028-02-01',null,false,null,null,null)$$,'22023','Invalid payment search conditions.','逆転した期間を拒否');
select throws_ok($$select public.search_mcp_payments(public.get_authenticated_default_book_id(),'2028-02-01','2028-02-29',99999999,false,null,null,null)$$,'22023','Category is unavailable.','不正カテゴリを拒否');
select throws_ok($$select public.search_mcp_payments(public.get_authenticated_default_book_id(),'2028-02-01','2028-02-29',null,false,null,'2028-02-01',null)$$,'22023','Invalid payment search conditions.','不完全カーソルを拒否');
select throws_ok($$select public.search_mcp_payments(public.get_authenticated_default_book_id(),'2028-02-01','2028-02-29',null,false,null,'2028-01-31',1)$$,'22023','Invalid payment search conditions.','範囲外カーソルを拒否');

reset role;
select ok(not has_function_privilege('anon','public.search_mcp_payments(bigint,date,date,bigint,boolean,text,date,bigint)','EXECUTE'),'匿名実行不可');
select * from finish();
rollback;

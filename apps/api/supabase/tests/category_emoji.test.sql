begin;

create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(11);

insert into auth.users (id, email)
values ('23450000-0000-0000-0000-000000000001', 'category-emoji@example.com');
select set_config(
  'request.jwt.claims',
  '{"sub":"23450000-0000-0000-0000-000000000001","email":"category-emoji@example.com"}',
  true
);
set local role authenticated;
select public.ensure_authenticated_user('Category Emoji User');

select public.create_category_with_pin_and_budget('食費', true, '2026-12-01', 10000, '🍽️');
select public.create_category_with_pin_and_budget('交通費', false, '2026-12-01', p_emoji => '🚃');
select public.create_category_with_pin_and_budget('その他', false, '2026-12-01');
select is(
  jsonb_object_agg(name, emoji),
  '{"食費":"🍽️","交通費":"🚃","その他":null}'::jsonb,
  'カテゴリ名を保ち、入力した絵文字と未設定を区別して保存する'
) from public.categories;

select public.update_category_with_pin_and_budget(
  id, name, true, '2026-12-01', p_emoji => '👩‍🍳'
) from public.categories where name = '食費';
select is(
  jsonb_object_agg(name, emoji),
  '{"食費":"👩‍🍳","交通費":"🚃","その他":null}'::jsonb,
  '複合絵文字への変更は対象カテゴリにのみ反映する'
) from public.categories;

select public.update_category_with_pin_and_budget(
  id, '外食費', true, '2026-12-01'
) from public.categories where name = '食費';
select is(
  (select emoji from public.categories where name = '外食費'),
  '👩‍🍳',
  '従来の引数で名前を変えても絵文字を維持する'
);

select throws_ok(
  $$select public.update_category_with_pin_and_budget(
    id, name, false, '2026-12-01', -1, 'set', '🍽️'
  ) from public.categories where name = '外食費'$$,
  '23514', null, '予算の制約違反で保存に失敗する'
);
select is(
  (select categories.emoji from public.categories
   join public.category_pins on category_pins.category_id = categories.id
   join public.category_budgets on category_budgets.category_id = categories.id
   where categories.name = '外食費' and category_budgets.amount = 10000),
  '👩‍🍳',
  '保存に失敗したときは絵文字・ピン・予算がすべて変更前のままになる'
);

select public.update_category_with_pin_and_budget(
  id, name, true, '2026-12-01', p_emoji => ''
) from public.categories where name = '外食費';
select is(
  jsonb_object_agg(name, emoji),
  '{"外食費":null,"交通費":"🚃","その他":null}'::jsonb,
  '空文字を指定すると対象カテゴリの絵文字を解除する'
) from public.categories;

select public.create_category_with_pin_and_budget('日用品', false, '2026-12-01', p_emoji => '');
select is(
  (select count(*) from public.categories where name = '日用品' and emoji is null),
  1::bigint,
  '作成時に空文字を入力すると絵文字は未設定になる'
);

select throws_ok(
  $$update public.categories set emoji = '' where name = 'その他'$$,
  '23514', null, '直接更新では未設定を空文字で保存できない'
);
select throws_ok(
  $$update public.categories set emoji = ' ' where name = 'その他'$$,
  '23514', null, '直接更新でも空白だけの値を保存できない'
);
select throws_ok(
  $$select public.create_category_with_pin_and_budget('外食', false, '2026-12-01', p_emoji => '🍽️ ')$$,
  '23514', null, '末尾に余分な空白を含む絵文字を登録できない'
);
select throws_ok(
  $$update public.categories set emoji = repeat('🚃', 17) where name = 'その他'$$,
  '23514', null, '直接更新でも長すぎる値を保存できない'
);

select * from finish();
rollback;

alter table public.categories
  add column emoji text
  constraint categories_emoji_check check (
    char_length(emoji) between 1 and 16 and emoji !~ '[[:space:]]'
  );

-- 既定引数を持つ同名関数が重複しないように旧シグネチャを置き換える。
drop function public.create_category_with_pin_and_budget(text, boolean, date, integer);
drop function public.update_category_with_pin_and_budget(bigint, text, boolean, date, integer, text);

create function public.create_category_with_pin_and_budget(
  p_category_name text,
  p_pinned boolean,
  p_effective_month date,
  p_budget_amount integer default null,
  p_emoji text default null
)
returns bigint as $$
declare
  authenticated_default_book_id bigint;
  created_category_id bigint;
  effective_month_start date;
begin
  authenticated_default_book_id := public.get_authenticated_default_book_id();
  effective_month_start := date_trunc('month', p_effective_month)::date;

  insert into public.categories (book_id, name, emoji)
  values (authenticated_default_book_id, p_category_name, nullif(p_emoji, ''))
  returning id into created_category_id;

  if p_pinned then
    insert into public.category_pins (category_id)
    values (created_category_id);
  end if;

  if p_budget_amount is not null then
    insert into public.category_budgets (book_id, category_id, effective_from, status, amount)
    values (
      authenticated_default_book_id,
      created_category_id,
      effective_month_start,
      'amount',
      p_budget_amount
    )
    on conflict (book_id, category_id, effective_year, effective_month)
    do update
      set status = excluded.status,
          amount = excluded.amount;
  end if;

  return created_category_id;
end;
$$ language plpgsql security invoker set search_path = public;

revoke all on function public.create_category_with_pin_and_budget(text, boolean, date, integer, text) from public;
revoke all on function public.create_category_with_pin_and_budget(text, boolean, date, integer, text) from anon;
grant execute on function public.create_category_with_pin_and_budget(text, boolean, date, integer, text) to authenticated;
grant execute on function public.create_category_with_pin_and_budget(text, boolean, date, integer, text) to service_role;

create function public.update_category_with_pin_and_budget(
  p_category_id bigint,
  p_category_name text,
  p_pinned boolean,
  p_effective_month date,
  p_budget_amount integer default null,
  p_budget_action text default 'keep',
  p_emoji text default null
)
returns void as $$
declare
  authenticated_user_id bigint;
  category_book_id bigint;
  effective_month_start date;
  updated_category_count integer;
  has_pin boolean;
begin
  if p_budget_action not in ('keep', 'set', 'unset') then
    raise exception 'Invalid category budget action.'
      using errcode = '22023';
  end if;

  if p_budget_action = 'set' and p_budget_amount is null then
    raise exception 'Category budget amount is required.'
      using errcode = '23514';
  end if;

  if p_budget_action <> 'set' and p_budget_amount is not null then
    raise exception 'Category budget amount is only allowed for set action.'
      using errcode = '23514';
  end if;

  authenticated_user_id := public.get_authenticated_user_id();
  effective_month_start := date_trunc('month', p_effective_month)::date;

  update public.categories
  set name = p_category_name,
      -- 旧クライアントの引数省略時は維持し、空文字で解除する。
      emoji = case when p_emoji is null then categories.emoji else nullif(p_emoji, '') end
  where categories.id = p_category_id
  returning book_id into category_book_id;

  get diagnostics updated_category_count = row_count;

  if updated_category_count <> 1 then
    raise exception 'Category was not updated.'
      using errcode = 'P0002';
  end if;

  select exists (
    select 1
    from public.category_pins
    where user_id = authenticated_user_id
      and category_id = p_category_id
  )
  into has_pin;

  if p_pinned and not has_pin then
    insert into public.category_pins (category_id)
    values (p_category_id);
  end if;

  if not p_pinned and has_pin then
    delete from public.category_pins
    where user_id = authenticated_user_id
      and category_id = p_category_id;
  end if;

  if p_budget_action = 'set' then
    insert into public.category_budgets (book_id, category_id, effective_from, status, amount)
    values (category_book_id, p_category_id, effective_month_start, 'amount', p_budget_amount)
    on conflict (book_id, category_id, effective_year, effective_month)
    do update
      set status = excluded.status,
          amount = excluded.amount;
  end if;

  if p_budget_action = 'unset' then
    insert into public.category_budgets (book_id, category_id, effective_from, status, amount)
    values (category_book_id, p_category_id, effective_month_start, 'none', null)
    on conflict (book_id, category_id, effective_year, effective_month)
    do update
      set status = excluded.status,
          amount = excluded.amount;
  end if;
end;
$$ language plpgsql security invoker set search_path = public;

revoke all on function public.update_category_with_pin_and_budget(bigint, text, boolean, date, integer, text, text) from public;
revoke all on function public.update_category_with_pin_and_budget(bigint, text, boolean, date, integer, text, text) from anon;
grant execute on function public.update_category_with_pin_and_budget(bigint, text, boolean, date, integer, text, text) to authenticated;
grant execute on function public.update_category_with_pin_and_budget(bigint, text, boolean, date, integer, text, text) to service_role;

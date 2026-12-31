-- 支出を対象月・帳簿で一度だけ集約し、未分類を含む全カテゴリを返す。
create function public.get_mcp_category_summary(p_book_id bigint, p_month date)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare
  next_month date;
  selected_book jsonb;
  totals jsonb;
begin
  if p_month is null or extract(day from p_month) <> 1 then
    raise exception 'Specify the first day of the month.' using errcode = '22023';
  end if;
  next_month := (p_month + interval '1 month')::date;
  select jsonb_build_object('id',b.id,'name',b.name) into selected_book
  from public.books b where b.id = p_book_id;
  if not found then
    raise exception 'Book is unavailable.' using errcode = '42501';
  end if;

  with spending as (
    select p.category_id, sum(p.amount) as total
    from public.payments p
    where p.book_id = p_book_id and p.date >= p_month and p.date < next_month
    group by p.category_id
  ), breakdown as (
    select c.id category_id, c.name category_name, c.emoji category_emoji,
      coalesce(s.total, 0) total, coalesce(budget.status, 'unset') budget_status,
      budget.amount budget_amount, 'category' kind
    from public.categories c
    left join spending s on s.category_id = c.id
    left join lateral (
      select cb.status, cb.amount from public.category_budgets cb
      where cb.book_id = p_book_id and cb.category_id = c.id and cb.effective_from < next_month
      order by cb.effective_from desc limit 1
    ) budget on true
    where c.book_id = p_book_id
    union all
    select null, null, null, coalesce((select s.total from spending s where s.category_id is null),0),
      'unset', null, 'uncategorized'
  )
  select jsonb_agg(jsonb_build_object(
    'categoryId', category_id,
    'categoryName', category_name,
    'categoryEmoji', category_emoji,
    'kind', kind,
    'totalAmount', total,
    'budgetStatus', budget_status,
    'budgetAmount', budget_amount,
    'budgetDifference', budget_amount - total
  ) order by category_id nulls last) into totals
  from breakdown;

  return jsonb_build_object('book',selected_book,'categories',totals);
end;
$$;

revoke all on function public.get_mcp_category_summary(bigint,date) from public, anon, authenticated, service_role;
grant execute on function public.get_mcp_category_summary(bigint,date) to authenticated;

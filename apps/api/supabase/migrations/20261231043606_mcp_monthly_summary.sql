-- 予算と支出合計を同じ帳簿・月・読み取りsnapshotで取得する。
create function public.get_mcp_monthly_summary(p_book_id bigint, p_month date)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare
  next_month date;
  summary jsonb;
begin
  if p_month is null or extract(day from p_month) <> 1 then
    raise exception 'Specify the first day of the month.' using errcode = '22023';
  end if;
  next_month := (p_month + interval '1 month')::date;

  select jsonb_build_object(
    'book', jsonb_build_object('id', b.id, 'name', b.name),
    'budgetStatus', coalesce(budget.status, 'unset'),
    'budgetAmount', budget.amount,
    'totalExpenditures', spending.total,
    'remainingAmount', budget.amount - spending.total
  ) into summary
  from public.books b
  left join lateral (
    select mb.status, mb.amount
    from public.monthly_budgets mb
    where mb.book_id = b.id and mb.effective_from < next_month
    order by mb.effective_from desc
    limit 1
  ) budget on true
  cross join lateral (
    select coalesce(sum(p.amount), 0) as total
    from public.payments p
    where p.book_id = b.id and p.date >= p_month and p.date < next_month
  ) spending
  where b.id = p_book_id;

  -- RLSで不可視の帳簿は、支出ゼロとして扱わない。
  if not found then
    raise exception 'Book is unavailable.' using errcode = '42501';
  end if;
  return summary;
end;
$$;

revoke all on function public.get_mcp_monthly_summary(bigint,date) from public, anon, authenticated, service_role;
grant execute on function public.get_mcp_monthly_summary(bigint,date) to authenticated;

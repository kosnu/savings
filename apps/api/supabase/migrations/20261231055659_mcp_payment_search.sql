-- Webと同じ日付・ID降順のkeysetを使い、次ページ判定用に1件多く取得する。
create index idx_payments_book_date_id on public.payments (book_id, date desc, id desc);

create function public.search_mcp_payments(
  p_book_id bigint, p_start_date date, p_end_date date,
  p_category_id bigint, p_uncategorized boolean, p_note_query text,
  p_before_date date, p_before_id bigint
)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare
  selected_book jsonb;
  payments jsonb;
  next_cursor jsonb := null;
begin
  if p_start_date is null or p_end_date is null or not isfinite(p_start_date)
    or not isfinite(p_end_date) or p_start_date > p_end_date
    or p_uncategorized is null or (p_uncategorized and p_category_id is not null)
    or (p_note_query is not null and (btrim(p_note_query) = '' or length(p_note_query) > 255))
    or (p_before_date is null) <> (p_before_id is null)
    or (p_before_id is not null and (p_before_id <= 0 or p_before_date < p_start_date or p_before_date > p_end_date)) then
    raise exception 'Invalid payment search conditions.' using errcode = '22023';
  end if;
  select jsonb_build_object('id', b.id, 'name', b.name) into selected_book
  from public.books b where b.id = p_book_id;
  if not found then
    raise exception 'Book is unavailable.' using errcode = '42501';
  end if;
  if p_category_id is not null and not exists (
    select 1 from public.categories c where c.id = p_category_id and c.book_id = p_book_id
  ) then
    raise exception 'Category is unavailable.' using errcode = '22023';
  end if;

  with page as materialized (
    select p.id, p.date, p.amount, p.category_id, p.note
    from public.payments p
    where p.book_id = p_book_id and p.date between p_start_date and p_end_date
      and (p_category_id is null or p.category_id = p_category_id)
      and (not p_uncategorized or p.category_id is null)
      and (p_note_query is null or strpos(lower(p.note), lower(p_note_query)) > 0)
      and (p_before_date is null or (p.date, p.id) < (p_before_date, p_before_id))
    order by p.date desc, p.id desc
    limit 31
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id, 'date', p.date, 'amount', p.amount,
    'categoryId', p.category_id, 'categoryName', c.name, 'note', nullif(p.note, '')
  ) order by p.date desc, p.id desc), '[]'::jsonb)
  into payments from page p
  left join public.categories c on c.id = p.category_id and c.book_id = p_book_id;
  if jsonb_array_length(payments) = 31 then
    next_cursor := jsonb_build_object('date', payments->29->'date', 'id', payments->29->'id');
    payments := payments - 30;
  end if;
  return jsonb_build_object('book', selected_book, 'payments', payments, 'nextCursor', next_cursor);
end;
$$;

revoke all on function public.search_mcp_payments(bigint,date,date,bigint,boolean,text,date,bigint) from public, anon, authenticated, service_role;
grant execute on function public.search_mcp_payments(bigint,date,date,bigint,boolean,text,date,bigint) to authenticated;

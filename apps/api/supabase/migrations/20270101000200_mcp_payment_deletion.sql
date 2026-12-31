-- 既存grantにscopeを追加せず、新しく同意したgrantだけが削除できる。
alter table private.mcp_connections drop constraint mcp_connections_scopes_check;
alter table private.mcp_connections add constraint mcp_connections_scopes_check check (
  cardinality(scopes) between 1 and 4
  and array_position(scopes, null) is null
  and scopes <@ array['household:read','payments:create','payments:update','payments:delete']::text[]
);

-- 対象の値と行versionをhashに固定する。支払い本体やメモはledgerに複製しない。
create table private.mcp_payment_deletion_requests (
  operation_id uuid primary key default gen_random_uuid(),
  grant_id text not null references private.mcp_connections(grant_id) on delete cascade,
  book_id bigint not null,
  payment_id bigint not null,
  snapshot_hash bytea not null,
  expires_at timestamptz not null,
  deleted_at timestamptz
);
alter table private.mcp_payment_deletion_requests enable row level security;
revoke all on private.mcp_payment_deletion_requests from public, anon, authenticated, service_role;
create index mcp_payment_deletion_requests_grant_idx on private.mcp_payment_deletion_requests(grant_id);

create function private.prepare_mcp_payment_deletion(p_grant_id text, p_book_id bigint, p_payment_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare actor_id bigint;
declare book jsonb;
declare target record;
declare category_name text;
declare proposal private.mcp_payment_deletion_requests;
begin
  actor_id := private.require_mcp_payment_grant(p_grant_id,'payments:delete');
  book := private.resolve_mcp_payment_target(actor_id,p_book_id,null);
  select p.*, p.xmin::text as row_version into target from public.payments p
    where p.id = p_payment_id and p.book_id = p_book_id for share;
  if not found then
    raise exception 'Payment is unavailable.' using errcode = '22023';
  end if;
  select c.name into category_name from public.categories c
    where c.id = target.category_id and c.book_id = p_book_id;
  perform private.require_mcp_payment_grant(p_grant_id,'payments:delete');
  delete from private.mcp_payment_deletion_requests r
    where r.grant_id = p_grant_id and r.deleted_at is null and r.expires_at <= clock_timestamp();
  insert into private.mcp_payment_deletion_requests (grant_id,book_id,payment_id,snapshot_hash,expires_at)
    values (p_grant_id,p_book_id,p_payment_id,extensions.digest(to_jsonb(target)::text,'sha256'),clock_timestamp() + interval '10 minutes')
    returning * into proposal;
  return jsonb_build_object('operationId',proposal.operation_id,'expiresAt',proposal.expires_at,
    'bookId',p_book_id,'bookName',book->>'book_name',
    'payment',jsonb_build_object('id',target.id,'date',target.date,'amount',target.amount,
      'categoryId',target.category_id,'categoryName',category_name,'note',nullif(target.note,'')));
end;
$$;

create function private.confirm_mcp_payment_deletion(p_grant_id text, p_operation_id uuid, p_book_id bigint, p_payment_id bigint)
returns bigint language plpgsql volatile security definer set search_path = '' as $$
declare actor_id bigint;
declare proposal private.mcp_payment_deletion_requests;
declare target record;
declare removed_id bigint;
begin
  actor_id := private.require_mcp_payment_grant(p_grant_id,'payments:delete');
  select * into proposal from private.mcp_payment_deletion_requests r
    where r.operation_id = p_operation_id and r.grant_id = p_grant_id for update;
  if not found or proposal.book_id is distinct from p_book_id or proposal.payment_id is distinct from p_payment_id then
    raise exception 'Payment deletion confirmation is unavailable.' using errcode = '22023';
  end if;
  perform private.resolve_mcp_payment_target(actor_id,proposal.book_id,null);
  perform private.require_mcp_payment_grant(p_grant_id,'payments:delete');
  if proposal.deleted_at is not null then
    return proposal.payment_id;
  end if;
  if proposal.expires_at <= clock_timestamp() then
    raise exception 'Payment deletion confirmation has expired.' using errcode = '22023';
  end if;
  select p.*, p.xmin::text as row_version into target from public.payments p
    where p.id = proposal.payment_id and p.book_id = proposal.book_id for update;
  if not found or proposal.snapshot_hash is distinct from extensions.digest(to_jsonb(target)::text,'sha256') then
    raise exception 'Payment changed or is unavailable; prepare a new confirmation.' using errcode = '22023';
  end if;
  -- lock待機後も有効期限と認可を確認し、削除と再試行結果を同一transactionで確定する。
  perform private.require_mcp_payment_grant(p_grant_id,'payments:delete');
  if proposal.expires_at <= clock_timestamp() then
    raise exception 'Payment deletion confirmation has expired.' using errcode = '22023';
  end if;
  delete from public.payments p where p.id = proposal.payment_id and p.book_id = proposal.book_id
    returning p.id into removed_id;
  if removed_id is distinct from proposal.payment_id then
    raise exception 'Payment is unavailable.' using errcode = '22023';
  end if;
  update private.mcp_payment_deletion_requests set deleted_at = clock_timestamp()
    where operation_id = p_operation_id;
  return removed_id;
end;
$$;

create function private.cancel_mcp_payment_deletion(p_grant_id text, p_operation_id uuid)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
begin
  perform private.require_mcp_payment_grant(p_grant_id,'payments:delete');
  delete from private.mcp_payment_deletion_requests r
    where r.grant_id = p_grant_id and r.operation_id = p_operation_id and r.deleted_at is null;
  return found;
end;
$$;

create function public.prepare_mcp_payment_deletion(p_grant_id text, p_book_id bigint, p_payment_id bigint)
returns jsonb language sql volatile security invoker set search_path = '' as $$
  select private.prepare_mcp_payment_deletion($1,$2,$3);
$$;
create function public.confirm_mcp_payment_deletion(p_grant_id text, p_operation_id uuid, p_book_id bigint, p_payment_id bigint)
returns bigint language sql volatile security invoker set search_path = '' as $$
  select private.confirm_mcp_payment_deletion($1,$2,$3,$4);
$$;
create function public.cancel_mcp_payment_deletion(p_grant_id text, p_operation_id uuid)
returns boolean language sql volatile security invoker set search_path = '' as $$
  select private.cancel_mcp_payment_deletion($1,$2);
$$;

revoke all on function private.prepare_mcp_payment_deletion(text,bigint,bigint), private.confirm_mcp_payment_deletion(text,uuid,bigint,bigint), private.cancel_mcp_payment_deletion(text,uuid), public.prepare_mcp_payment_deletion(text,bigint,bigint), public.confirm_mcp_payment_deletion(text,uuid,bigint,bigint), public.cancel_mcp_payment_deletion(text,uuid) from public, anon, authenticated, service_role;
grant execute on function private.prepare_mcp_payment_deletion(text,bigint,bigint), private.confirm_mcp_payment_deletion(text,uuid,bigint,bigint), private.cancel_mcp_payment_deletion(text,uuid), public.prepare_mcp_payment_deletion(text,bigint,bigint), public.confirm_mcp_payment_deletion(text,uuid,bigint,bigint), public.cancel_mcp_payment_deletion(text,uuid) to authenticated;

-- 新しい既知のcascade依存を削除処理に含め、既存の未知依存拒否を維持する。
create or replace function private.purge_account(subject uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  app_user_id bigint;
  book_ids bigint[];
  orphan_ids bigint[];
  storage_owned boolean;
begin
  perform 1 from auth.users where id = subject for update;
  if not found then raise exception 'auth_missing' using errcode = 'P2081'; end if;
  select id into app_user_id from public.users where auth_user_id = subject;
  select coalesce(array_agg(book_id order by book_id), '{}'::bigint[]) into book_ids
    from public.book_members where book_members.user_id = app_user_id;
  perform 1 from public.books where id = any(book_ids) order by id for update;
  -- lock待機後のsnapshotで、最後のmembershipかどうかを再検査する。
  select coalesce(array_agg(b.id), '{}'::bigint[]) into orphan_ids from public.books b
  where b.id = any(book_ids) and not exists (
    select 1 from public.book_members m where m.book_id = b.id and m.user_id <> app_user_id
  );
  if to_regclass('storage.objects') is not null then
    execute 'select exists (select 1 from storage.objects where owner_id = $1 or owner::text = $1)'
      into storage_owned using subject::text;
    if storage_owned then raise exception 'storage_dependency' using errcode = 'P2082'; end if;
  end if;
  if exists (
    with recursive dependents(rel) as (
      select unnest(array['auth.users'::regclass::oid, 'public.books'::regclass::oid])
      union select f.conrelid from pg_catalog.pg_constraint f join dependents d on d.rel = f.confrelid where f.contype = 'f'
    ) select 1 from dependents d join pg_catalog.pg_class c on c.oid = d.rel
      join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname || '.' || c.relname <> all(array[
      'auth.users', 'auth.identities', 'auth.sessions', 'auth.refresh_tokens', 'auth.mfa_factors',
      'auth.mfa_challenges', 'auth.mfa_amr_claims', 'auth.one_time_tokens', 'auth.oauth_authorizations',
      'auth.oauth_consents', 'auth.webauthn_challenges', 'auth.webauthn_credentials',
      'auth.scim_users', 'auth.mfa_recovery_code_sets', 'auth.mfa_recovery_codes',
      'public.users', 'public.books', 'public.book_members', 'public.payments', 'public.categories',
      'public.category_pins', 'public.monthly_budgets', 'public.category_budgets', 'private.mcp_connections', 'private.mcp_payment_requests', 'private.mcp_payment_update_requests', 'private.mcp_payment_deletion_requests'
    ])
  ) then raise exception 'unknown_dependency' using errcode = 'P2083'; end if;
  delete from auth.users where id = subject;
  if exists (select 1 from auth.users where id = subject)
    or exists (select 1 from private.mcp_connections where auth_user_id = subject)
    or exists (select 1 from public.users where auth_user_id = subject)
    or exists (select 1 from public.book_members m where m.user_id = app_user_id)
    or exists (select 1 from public.books where id = any(orphan_ids)) then
    raise exception 'integrity' using errcode = 'P2084';
  end if;
end;
$$;

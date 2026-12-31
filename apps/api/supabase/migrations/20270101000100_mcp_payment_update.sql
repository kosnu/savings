-- 新規scopeを許可する。既存のscope配列・grantは書き換えない。
alter table private.mcp_connections drop constraint mcp_connections_scopes_check;
alter table private.mcp_connections add constraint mcp_connections_scopes_check check (
  cardinality(scopes) between 1 and 3
  and array_position(scopes, null) is null
  and scopes <@ array['household:read','payments:create','payments:update']::text[]
);

-- 操作の対象・変更内容・元の状態をハッシュに結び付け、結果を同一transactionで記録する。
create table private.mcp_payment_update_requests (
  operation_id uuid primary key default gen_random_uuid(),
  grant_id text not null references private.mcp_connections(grant_id) on delete cascade,
  book_id bigint not null,
  payment_id bigint not null,
  payload_hash bytea not null,
  original_hash bytea not null,
  expires_at timestamptz not null,
  completed boolean not null default false
);
alter table private.mcp_payment_update_requests enable row level security;
revoke all on private.mcp_payment_update_requests from public, anon, authenticated, service_role;
create index mcp_payment_update_requests_grant_idx on private.mcp_payment_update_requests(grant_id);

-- 登録・変更の両方で、認可scopeとaccount/grantロックの実装を共有する。
create or replace function private.require_mcp_payment_grant(p_grant_id text, p_scope text)
returns bigint language plpgsql volatile security definer set search_path = '' as $$
declare actor_id bigint;
begin
  if auth.uid() is null then
    raise exception 'Connection is unavailable.' using errcode = '42501';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(private.account_deletion_lock_key(auth.uid()));
  actor_id := public.get_authenticated_user_id();
  perform 1 from private.mcp_connections c
    where c.grant_id = p_grant_id and c.auth_user_id = auth.uid()
      and c.revoked_at is null and c.expires_at > clock_timestamp()
      and c.scopes @> array[p_scope]::text[]
    for share;
  if not found then
    raise exception 'Connection is unavailable.' using errcode = '42501';
  end if;
  return actor_id;
end;
$$;
create or replace function private.require_mcp_payment_grant(p_grant_id text)
returns bigint language sql volatile security definer set search_path = '' as $$
  select private.require_mcp_payment_grant($1,'payments:create');
$$;

create function private.mcp_payment_update_hash(p_book_id bigint,p_payment_id bigint,p_changes jsonb)
returns bytea language sql stable security invoker set search_path = '' as $$
  select extensions.digest(jsonb_build_object('book_id',$1,'payment_id',$2,'changes',$3)::text,'sha256');
$$;

-- patchは許可された列のみ。任意項目のnullと未指定を区別する。
create function private.check_mcp_payment_patch(p_changes jsonb)
returns void language plpgsql stable security invoker set search_path = '' as $$
declare candidate public.payments;
begin
  if p_changes is null or jsonb_typeof(p_changes) <> 'object'
    or p_changes = '{}'::jsonb
    or (p_changes - array['date','amount','categoryId','note']) <> '{}'::jsonb
    or (p_changes ? 'date' and jsonb_typeof(p_changes->'date') <> 'string')
    or (p_changes ? 'amount' and jsonb_typeof(p_changes->'amount') <> 'number')
    or (p_changes ? 'categoryId' and jsonb_typeof(p_changes->'categoryId') not in ('number','null'))
    or (p_changes ? 'note' and jsonb_typeof(p_changes->'note') not in ('string','null')) then
    raise exception 'Payment changes are invalid.' using errcode = '22023';
  end if;
  -- 値のアプリ固有の上限はWorkerのschemaを正本とする。ここではDB列への変換で
  -- 承認内容が丸め・切り捨てられたり、日付が暗黙に解釈されたりしないことを確認する。
  if p_changes ? 'date' then
    if (p_changes->>'date') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
      raise exception 'Payment changes are invalid.' using errcode = '22023';
    end if;
    candidate.date := (p_changes->>'date')::date;
  end if;
  if p_changes ? 'amount' then
    candidate.amount := (p_changes->>'amount')::numeric;
    if candidate.amount is distinct from (p_changes->>'amount')::numeric then
      raise exception 'Payment changes are invalid.' using errcode = '22023';
    end if;
  end if;
  if p_changes ? 'categoryId' then
    candidate.category_id := (p_changes->>'categoryId')::bigint;
    if candidate.category_id::numeric is distinct from (p_changes->>'categoryId')::numeric then
      raise exception 'Payment changes are invalid.' using errcode = '22023';
    end if;
  end if;
  if p_changes ? 'note' then
    candidate.note := p_changes->>'note';
    if candidate.note is distinct from (p_changes->>'note') then
      raise exception 'Payment changes are invalid.' using errcode = '22023';
    end if;
  end if;
exception
  when invalid_text_representation or invalid_datetime_format or datetime_field_overflow
    or numeric_value_out_of_range or string_data_right_truncation then
    raise exception 'Payment changes are invalid.' using errcode = '22023';
end;
$$;

create function private.prepare_mcp_payment_update(p_grant_id text,p_book_id bigint,p_payment_id bigint,p_changes jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare actor_id bigint;
declare target jsonb;
declare original record;
declare before_payment jsonb;
declare after_payment jsonb;
declare proposal private.mcp_payment_update_requests;
begin
  actor_id := private.require_mcp_payment_grant(p_grant_id,'payments:update');
  perform private.check_mcp_payment_patch(p_changes);
  target := private.resolve_mcp_payment_target(actor_id,p_book_id,(p_changes->>'categoryId')::bigint);
  select p.date,p.amount,p.category_id,p.note,p.xmin::text as version into original
    from public.payments p where p.id=p_payment_id and p.book_id=p_book_id for share;
  if not found then
    raise exception 'Payment is unavailable.' using errcode = '42501';
  end if;
  before_payment := jsonb_build_object('date',original.date,'amount',original.amount,'categoryId',original.category_id,'note',original.note);
  after_payment := before_payment || p_changes;
  delete from private.mcp_payment_update_requests r
    where r.grant_id=p_grant_id and not r.completed and r.expires_at <= clock_timestamp();
  insert into private.mcp_payment_update_requests (grant_id,book_id,payment_id,payload_hash,original_hash,expires_at)
    values (p_grant_id,p_book_id,p_payment_id,private.mcp_payment_update_hash(p_book_id,p_payment_id,p_changes),
      extensions.digest((before_payment || jsonb_build_object('version',original.version))::text,'sha256'),clock_timestamp()+interval '10 minutes')
    returning * into proposal;
  return jsonb_build_object('operation_id',proposal.operation_id,'expires_at',proposal.expires_at,
    'book_name',target->'book_name','before',before_payment,'after',after_payment,
    'before_category_name',(select c.name from public.categories c where c.id=original.category_id and c.book_id=p_book_id),
    'after_category_name',case when p_changes ? 'categoryId' then target->'category_name'
      else to_jsonb((select c.name from public.categories c where c.id=original.category_id and c.book_id=p_book_id)) end);
end;
$$;

create function private.confirm_mcp_payment_update(p_grant_id text,p_operation_id uuid,p_book_id bigint,p_payment_id bigint,p_changes jsonb)
returns bigint language plpgsql volatile security definer set search_path = '' as $$
declare actor_id bigint;
declare proposal private.mcp_payment_update_requests;
declare original record;
declare original_hash bytea;
declare saved_id bigint;
begin
  actor_id := private.require_mcp_payment_grant(p_grant_id,'payments:update');
  perform private.check_mcp_payment_patch(p_changes);
  select * into proposal from private.mcp_payment_update_requests r
    where r.grant_id=p_grant_id and r.operation_id=p_operation_id for update;
  if not found then
    raise exception 'Payment confirmation is unavailable.' using errcode = '22023';
  end if;
  if proposal.payload_hash is distinct from private.mcp_payment_update_hash(p_book_id,p_payment_id,p_changes) then
    raise exception 'Payment details changed; prepare a new confirmation.' using errcode = '22023';
  end if;
  perform private.resolve_mcp_payment_target(actor_id,proposal.book_id,case when proposal.completed then null else (p_changes->>'categoryId')::bigint end);
  perform private.require_mcp_payment_grant(p_grant_id,'payments:update');
  if proposal.completed then
    return proposal.payment_id;
  end if;
  if proposal.expires_at <= clock_timestamp() then
    raise exception 'Payment confirmation has expired.' using errcode = '22023';
  end if;
  select p.date,p.amount,p.category_id,p.note,p.xmin::text as version into original
    from public.payments p where p.id=proposal.payment_id and p.book_id=proposal.book_id for update;
  if not found then
    raise exception 'Payment is unavailable.' using errcode = '42501';
  end if;
  original_hash := extensions.digest(jsonb_build_object('date',original.date,'amount',original.amount,'categoryId',original.category_id,'note',original.note,'version',original.version)::text,'sha256');
  if proposal.original_hash is distinct from original_hash then
    raise exception 'Payment changed since preparation.' using errcode = '22023';
  end if;
  -- 行ロックの取得後に期限とscopeを再検査し、承認されたpatch以外は保持する。
  perform private.require_mcp_payment_grant(p_grant_id,'payments:update');
  if proposal.expires_at <= clock_timestamp() then
    raise exception 'Payment confirmation has expired.' using errcode = '22023';
  end if;
  update public.payments p set
    date=case when p_changes ? 'date' then (p_changes->>'date')::date else p.date end,
    amount=case when p_changes ? 'amount' then (p_changes->>'amount')::numeric else p.amount end,
    category_id=case when p_changes ? 'categoryId' then (p_changes->>'categoryId')::bigint else p.category_id end,
    note=case when p_changes ? 'note' then p_changes->>'note' else p.note end
    where p.id=proposal.payment_id and p.book_id=proposal.book_id returning p.id into saved_id;
  if saved_id is distinct from proposal.payment_id then
    raise exception 'Payment is unavailable.' using errcode = '42501';
  end if;
  update private.mcp_payment_update_requests set completed=true where operation_id=p_operation_id;
  return saved_id;
end;
$$;

create function private.cancel_mcp_payment_update(p_grant_id text,p_operation_id uuid)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
begin
  perform private.require_mcp_payment_grant(p_grant_id,'payments:update');
  delete from private.mcp_payment_update_requests r
    where r.grant_id=p_grant_id and r.operation_id=p_operation_id and not r.completed;
  return found;
end;
$$;

create function public.prepare_mcp_payment_update(p_grant_id text,p_book_id bigint,p_payment_id bigint,p_changes jsonb)
returns jsonb language sql volatile security invoker set search_path = '' as $$
  select private.prepare_mcp_payment_update($1,$2,$3,$4);
$$;
create function public.confirm_mcp_payment_update(p_grant_id text,p_operation_id uuid,p_book_id bigint,p_payment_id bigint,p_changes jsonb)
returns bigint language sql volatile security invoker set search_path = '' as $$
  select private.confirm_mcp_payment_update($1,$2,$3,$4,$5);
$$;
create function public.cancel_mcp_payment_update(p_grant_id text,p_operation_id uuid)
returns boolean language sql volatile security invoker set search_path = '' as $$
  select private.cancel_mcp_payment_update($1,$2);
$$;

revoke all on function private.require_mcp_payment_grant(text,text), private.mcp_payment_update_hash(bigint,bigint,jsonb), private.check_mcp_payment_patch(jsonb) from public, anon, authenticated, service_role;
revoke all on function private.prepare_mcp_payment_update(text,bigint,bigint,jsonb), private.confirm_mcp_payment_update(text,uuid,bigint,bigint,jsonb), private.cancel_mcp_payment_update(text,uuid), public.prepare_mcp_payment_update(text,bigint,bigint,jsonb), public.confirm_mcp_payment_update(text,uuid,bigint,bigint,jsonb), public.cancel_mcp_payment_update(text,uuid) from public, anon, authenticated, service_role;
grant execute on function private.prepare_mcp_payment_update(text,bigint,bigint,jsonb), private.confirm_mcp_payment_update(text,uuid,bigint,bigint,jsonb), private.cancel_mcp_payment_update(text,uuid), public.prepare_mcp_payment_update(text,bigint,bigint,jsonb), public.confirm_mcp_payment_update(text,uuid,bigint,bigint,jsonb), public.cancel_mcp_payment_update(text,uuid) to authenticated;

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
      'public.category_pins', 'public.monthly_budgets', 'public.category_budgets', 'private.mcp_connections', 'private.mcp_payment_requests', 'private.mcp_payment_update_requests'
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

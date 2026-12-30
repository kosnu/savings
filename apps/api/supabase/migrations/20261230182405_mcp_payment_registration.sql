-- 承認予定の入力はハッシュだけを保持し、同じ操作の再試行を1つの支払いに結び付ける。
create table private.mcp_payment_requests (
  operation_id uuid primary key default gen_random_uuid(),
  grant_id text not null references private.mcp_connections(grant_id) on delete cascade,
  book_id bigint not null,
  payload_hash bytea not null,
  expires_at timestamptz not null,
  payment_id bigint
);
alter table private.mcp_payment_requests enable row level security;
revoke all on private.mcp_payment_requests from public, anon, authenticated, service_role;
create index mcp_payment_requests_grant_idx on private.mcp_payment_requests(grant_id);

-- 削除予約・連携解除・帳簿権限を処理する既存の正本を、書き込みと同じtransactionで確認する。
create function private.require_mcp_payment_grant(p_grant_id text)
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
      and c.scopes @> array['payments:create']::text[]
    for share;
  if not found then
    raise exception 'Connection is unavailable.' using errcode = '42501';
  end if;
  return actor_id;
end;
$$;

create function private.resolve_mcp_payment_target(p_actor_id bigint, p_book_id bigint, p_category_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare book_name text;
declare category_name text;
begin
  select b.name into book_name from public.books b join public.book_members m on m.book_id = b.id
    where b.id = p_book_id and m.user_id = p_actor_id for share of b, m;
  if not found then
    raise exception 'Book is unavailable.' using errcode = '42501';
  end if;
  if p_category_id is not null then
    select c.name into category_name from public.categories c
      where c.id = p_category_id and c.book_id = p_book_id for share;
    if not found then
      raise exception 'Category is unavailable.' using errcode = '42501';
    end if;
  end if;
  return jsonb_build_object('book_name', book_name, 'category_name', category_name);
end;
$$;

create function private.mcp_payment_payload_hash(p_book_id bigint, p_date date, p_amount bigint, p_category_id bigint, p_note text)
returns bytea language sql stable security invoker set search_path = '' as $$
  select extensions.digest(jsonb_build_object('book_id',$1,'date',$2,'amount',$3,'category_id',$4,'note',$5)::text, 'sha256');
$$;

create function private.prepare_mcp_payment(p_grant_id text, p_book_id bigint, p_date date, p_amount bigint, p_category_id bigint, p_note text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare actor_id bigint;
declare target jsonb;
declare proposal private.mcp_payment_requests;
begin
  actor_id := private.require_mcp_payment_grant(p_grant_id);
  target := private.resolve_mcp_payment_target(actor_id, p_book_id, p_category_id);
  delete from private.mcp_payment_requests r
    where r.grant_id = p_grant_id and r.payment_id is null and r.expires_at <= clock_timestamp();
  insert into private.mcp_payment_requests (grant_id,book_id,payload_hash,expires_at)
    values (p_grant_id,p_book_id,private.mcp_payment_payload_hash(p_book_id,p_date,p_amount,p_category_id,p_note),clock_timestamp() + interval '10 minutes')
    returning * into proposal;
  return target || jsonb_build_object('operation_id',proposal.operation_id,'expires_at',proposal.expires_at);
end;
$$;

create function private.confirm_mcp_payment(p_grant_id text, p_operation_id uuid, p_book_id bigint, p_date date, p_amount bigint, p_category_id bigint, p_note text)
returns bigint language plpgsql volatile security definer set search_path = '' as $$
declare actor_id bigint;
declare proposal private.mcp_payment_requests;
declare saved_id bigint;
begin
  actor_id := private.require_mcp_payment_grant(p_grant_id);
  select * into proposal from private.mcp_payment_requests r
    where r.operation_id = p_operation_id and r.grant_id = p_grant_id for update;
  if not found then
    raise exception 'Payment confirmation is unavailable.' using errcode = '22023';
  end if;
  if proposal.payload_hash is distinct from private.mcp_payment_payload_hash(p_book_id,p_date,p_amount,p_category_id,p_note) then
    raise exception 'Payment details changed; prepare a new confirmation.' using errcode = '22023';
  end if;
  perform private.resolve_mcp_payment_target(actor_id, proposal.book_id, case when proposal.payment_id is null then p_category_id else null end);
  perform private.require_mcp_payment_grant(p_grant_id);
  if proposal.payment_id is not null then
    return proposal.payment_id;
  end if;
  if proposal.expires_at <= clock_timestamp() then
    raise exception 'Payment confirmation has expired.' using errcode = '22023';
  end if;
  -- 確認済みの入力と一致した場合に限り、同じtransactionで支払いと結果を保存する。
  insert into public.payments (book_id,date,amount,category_id,note)
    values (p_book_id,p_date,p_amount,p_category_id,p_note)
    returning id into saved_id;
  update private.mcp_payment_requests set payment_id = saved_id
    where operation_id = p_operation_id;
  return saved_id;
end;
$$;

create function private.cancel_mcp_payment(p_grant_id text, p_operation_id uuid)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
begin
  perform private.require_mcp_payment_grant(p_grant_id);
  delete from private.mcp_payment_requests r
    where r.grant_id = p_grant_id and r.operation_id = p_operation_id and r.payment_id is null;
  return found;
end;
$$;

create function public.prepare_mcp_payment(p_grant_id text, p_book_id bigint, p_date date, p_amount bigint, p_category_id bigint, p_note text)
returns jsonb language sql volatile security invoker set search_path = '' as $$
  select private.prepare_mcp_payment($1,$2,$3,$4,$5,$6);
$$;
create function public.confirm_mcp_payment(p_grant_id text, p_operation_id uuid, p_book_id bigint, p_date date, p_amount bigint, p_category_id bigint, p_note text)
returns bigint language sql volatile security invoker set search_path = '' as $$
  select private.confirm_mcp_payment($1,$2,$3,$4,$5,$6,$7);
$$;
create function public.cancel_mcp_payment(p_grant_id text, p_operation_id uuid)
returns boolean language sql volatile security invoker set search_path = '' as $$
  select private.cancel_mcp_payment($1,$2);
$$;

revoke all on function private.require_mcp_payment_grant(text), private.resolve_mcp_payment_target(bigint,bigint,bigint), private.mcp_payment_payload_hash(bigint,date,bigint,bigint,text) from public, anon, authenticated, service_role;
revoke all on function private.prepare_mcp_payment(text,bigint,date,bigint,bigint,text), private.confirm_mcp_payment(text,uuid,bigint,date,bigint,bigint,text), private.cancel_mcp_payment(text,uuid), public.prepare_mcp_payment(text,bigint,date,bigint,bigint,text), public.confirm_mcp_payment(text,uuid,bigint,date,bigint,bigint,text), public.cancel_mcp_payment(text,uuid) from public, anon, authenticated, service_role;
grant execute on function private.prepare_mcp_payment(text,bigint,date,bigint,bigint,text), private.confirm_mcp_payment(text,uuid,bigint,date,bigint,bigint,text), private.cancel_mcp_payment(text,uuid), public.prepare_mcp_payment(text,bigint,date,bigint,bigint,text), public.confirm_mcp_payment(text,uuid,bigint,date,bigint,bigint,text), public.cancel_mcp_payment(text,uuid) to authenticated;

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
      'public.category_pins', 'public.monthly_budgets', 'public.category_budgets', 'private.mcp_connections', 'private.mcp_payment_requests'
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

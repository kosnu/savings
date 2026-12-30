-- OAuthのgrantはWorkerに保存し、利用許可の有効性はDBを正本にする。
create table private.mcp_connections (
  grant_id text primary key check (length(grant_id) between 1 and 200),
  auth_user_id uuid not null references auth.users(id) on delete cascade,
  client_id text not null check (length(client_id) between 1 and 2048),
  client_name text not null check (length(client_name) between 1 and 256),
  scopes text[] not null check (
    cardinality(scopes) between 1 and 2
    and array_position(scopes, null) is null
    and scopes <@ array['household:read','payments:create']::text[]
  ),
  authorized_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz
);
alter table private.mcp_connections enable row level security;
revoke all on private.mcp_connections from public, anon, authenticated;
create index mcp_connections_user_idx on private.mcp_connections (auth_user_id, client_id);

create function private.register_mcp_connection(p_grant_id text, p_client_id text, p_client_name text, p_scopes text[])
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not private.is_account_active() then
    raise exception 'Account is unavailable.' using errcode = '42501';
  end if;
  -- 同じクライアントを再認可したときは新しいgrantに切り替える。
  -- grant_idの再利用は主キーで拒否され、失敗時は旧grantの解除もrollbackする。
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(auth.uid()::text || ':' || p_client_id, 0));
  update private.mcp_connections set revoked_at = now()
    where auth_user_id = auth.uid() and client_id = p_client_id and revoked_at is null;
  insert into private.mcp_connections (grant_id, auth_user_id, client_id, client_name, scopes, expires_at)
    values (p_grant_id, auth.uid(), p_client_id, p_client_name, p_scopes, now() + interval '30 days');
end;
$$;

create function private.is_mcp_connection_active(p_grant_id text, p_scopes text[])
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_account_active() and exists (
    select 1 from private.mcp_connections
    where auth_user_id = auth.uid() and grant_id = p_grant_id
      and revoked_at is null and expires_at > now()
      and cardinality(p_scopes) > 0 and array_position(p_scopes, null) is null
      and p_scopes <@ scopes
  );
$$;

create function private.list_mcp_connections()
returns table(grant_id text, client_name text, scopes text[], authorized_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_account_active() then
    raise exception 'Account is unavailable.' using errcode = '42501';
  end if;
  return query select c.grant_id, c.client_name, c.scopes, c.authorized_at
    from private.mcp_connections c
    where c.auth_user_id = auth.uid() and c.revoked_at is null and c.expires_at > now()
    order by c.authorized_at desc, c.grant_id;
end;
$$;

create function private.revoke_mcp_connection(p_grant_id text)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
begin
  if not private.is_account_active() then
    raise exception 'Account is unavailable.' using errcode = '42501';
  end if;
  -- 解除済みの同じ本人grantへの再試行は成功扱い。別人・不存在を区別しない。
  update private.mcp_connections set revoked_at = coalesce(revoked_at, now())
    where auth_user_id = auth.uid() and grant_id = p_grant_id;
  return found;
end;
$$;

create function public.register_mcp_connection(p_grant_id text, p_client_id text, p_client_name text, p_scopes text[])
returns void language sql volatile security invoker set search_path = '' as $$
  select private.register_mcp_connection($1,$2,$3,$4);
$$;
create function public.is_mcp_connection_active(p_grant_id text, p_scopes text[])
returns boolean language sql stable security invoker set search_path = '' as $$
  select private.is_mcp_connection_active($1,$2);
$$;
create function public.list_mcp_connections()
returns table(grant_id text, client_name text, scopes text[], authorized_at timestamptz)
language sql stable security invoker set search_path = '' as $$
  select * from private.list_mcp_connections();
$$;
create function public.revoke_mcp_connection(p_grant_id text)
returns boolean language sql volatile security invoker set search_path = '' as $$
  select private.revoke_mcp_connection($1);
$$;

revoke all on function private.register_mcp_connection(text,text,text,text[]), private.is_mcp_connection_active(text,text[]), private.list_mcp_connections(), private.revoke_mcp_connection(text), public.register_mcp_connection(text,text,text,text[]), public.is_mcp_connection_active(text,text[]), public.list_mcp_connections(), public.revoke_mcp_connection(text) from public, anon, authenticated, service_role;
grant execute on function private.register_mcp_connection(text,text,text,text[]), private.is_mcp_connection_active(text,text[]), private.list_mcp_connections(), private.revoke_mcp_connection(text), public.register_mcp_connection(text,text,text,text[]), public.is_mcp_connection_active(text,text[]), public.list_mcp_connections(), public.revoke_mcp_connection(text) to authenticated;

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
      'public.category_pins', 'public.monthly_budgets', 'public.category_budgets', 'private.mcp_connections'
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

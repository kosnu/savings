create or replace function private.request_account_deletion(request_id uuid, result_secret text, explanation_version text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  subject uuid := auth.uid();
  request private.account_deletion_requests;
  requested timestamptz;
  secret_hash bytea;
begin
  perform private.require_account_session();
  if request_id is null or result_secret is null or result_secret !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid deletion request.' using errcode = '22023';
  end if;
  secret_hash := extensions.digest(result_secret, 'sha256');
  perform pg_catalog.pg_advisory_xact_lock(private.account_deletion_lock_key(subject));
  select * into request from private.account_deletion_requests r where r.request_id = $1 for update;
  -- ロック待ちの間に期限を迎えた場合も、予約と再送のどちらも拒否する。
  if not exists (
    select 1 from auth.sessions s
    where s.id = (auth.jwt() ->> 'session_id')::uuid and s.user_id = subject
      and s.created_at <= clock_timestamp()
      and (s.not_after is null or s.not_after > clock_timestamp())
  ) then
    raise exception 'Valid account session required.' using errcode = '42501';
  end if;
  if request.request_id is not null then
    if request.auth_user_id <> subject or request.result_secret_hash <> secret_hash then
      raise exception 'Invalid deletion request.' using errcode = '22023';
    end if;
    if request.finished_at <= clock_timestamp() - interval '720 hours' then
      return jsonb_build_object('status', 'not_confirmed');
    end if;
    return private.account_deletion_result(request);
  end if;
  if explanation_version is distinct from '2026-11-06' then
    raise exception 'Refresh the deletion explanation.' using errcode = '22023';
  end if;
  if exists (select 1 from private.account_deletion_requests r where r.auth_user_id = subject and r.status = 'pending') then
    raise exception 'An account deletion is already pending.' using errcode = '23505';
  end if;
  perform public.get_authenticated_user_id();
  if not (select accepting_requests from private.account_deletion_control where singleton) then
    raise exception 'Account deletion requests are unavailable.' using errcode = '55000';
  end if;
  requested := clock_timestamp();
  insert into private.account_deletion_requests
    (request_id, auth_user_id, result_secret_hash, requested_at, delete_after, explanation_version, next_attempt_at)
  values ($1, subject, secret_hash, requested, requested + interval '168 hours', $3, requested)
  returning * into request;
  return private.account_deletion_result(request);
end;
$$;

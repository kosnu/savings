import {
  AuthorizationError,
  authorizationErrorRedirect,
  type ConsentDescription,
  type OAuthHelpers,
  OAuthError,
} from "@cloudflare/workers-oauth-provider"
import { createClient } from "@supabase/supabase-js"

export const scopes = ["household:read", "payments:create"] as const
export type Scope = (typeof scopes)[number]
export type AuthEnv = {
  SUPABASE_URL: string
  SUPABASE_PUBLISHABLE_KEY: string
}
export type SessionProps = { userId: string; accessToken: string; expiresAt: number }
export type GrantProps = SessionProps & { refreshToken: string; clientName: string }
export type AuthorizedSessionProps = SessionProps & { grantId: string }

export function isSessionProps(value: unknown): value is SessionProps {
  return (
    typeof value === "object" &&
    value !== null &&
    "userId" in value &&
    typeof value.userId === "string" &&
    "accessToken" in value &&
    typeof value.accessToken === "string" &&
    "expiresAt" in value &&
    typeof value.expiresAt === "number" &&
    Number.isFinite(value.expiresAt)
  )
}

export function isGrantProps(value: unknown): value is GrantProps {
  return (
    isSessionProps(value) &&
    "refreshToken" in value &&
    typeof value.refreshToken === "string" &&
    "clientName" in value &&
    typeof value.clientName === "string"
  )
}

function client(env: AuthEnv) {
  return createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
}

export async function authorizeAccount(env: AuthEnv, accessToken: string, userId: string) {
  const supabase = client(env)
  const { data, error } = await supabase.auth.getUser(accessToken)
  if (error) {
    if (error.status === 401 || error.status === 403) return false
    throw new OAuthError("temporarily_unavailable", {
      description: "Identity service unavailable",
      statusCode: 503,
    })
  }
  if (data.user?.id !== userId) return false
  // 既存のDB認可を通し、削除予約中・未初期化のアカウントを拒否する。
  const { data: account, error: accountError } = await createClient(
    env.SUPABASE_URL,
    env.SUPABASE_PUBLISHABLE_KEY,
    {
      auth: { persistSession: false, autoRefreshToken: false },
      accessToken: async () => accessToken,
    },
  ).rpc("get_authenticated_user_id")
  if (accountError) {
    if (accountError.code === "42501" || accountError.code === "PGRST301") return false
    throw new OAuthError("temporarily_unavailable", {
      description: "Account service unavailable",
      statusCode: 503,
    })
  }
  return account !== null && account !== undefined
}

export function accountClient(env: AuthEnv, token: string) {
  return createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    accessToken: async () => token,
  })
}

export async function registerConnection(
  env: AuthEnv,
  grant: GrantProps,
  grantId: string,
  clientId: string,
  allowedScopes: string[],
) {
  const { error } = await accountClient(env, grant.accessToken).rpc("register_mcp_connection", {
    p_grant_id: grantId,
    p_client_id: clientId,
    p_client_name: grant.clientName,
    p_scopes: allowedScopes,
  })
  if (error) {
    if (error.code === "23505" || error.code === "42501")
      throw new OAuthError("invalid_grant", { description: "Authorization is no longer valid" })
    throw new OAuthError("temporarily_unavailable", {
      description: "Connection service unavailable",
      statusCode: 503,
    })
  }
}

export async function isConnectionActive(
  env: AuthEnv,
  token: string,
  grantId: string,
  allowedScopes: string[],
) {
  const { data, error } = await accountClient(env, token).rpc("is_mcp_connection_active", {
    p_grant_id: grantId,
    p_scopes: allowedScopes,
  })
  if (error) {
    if (error.code === "42501" || error.code === "PGRST301") return false
    throw new OAuthError("temporarily_unavailable", {
      description: "Connection service unavailable",
      statusCode: 503,
    })
  }
  return data === true
}

function isScope(value: string): value is Scope {
  return scopes.some((scope) => value === scope)
}

const scopeLabels: Record<Scope, string> = {
  "household:read":
    "利用できる帳簿、カテゴリ、支払い、予算の参照 / Read accessible books, categories, payments and budgets",
  "payments:create": "個別に確認・承認した支払いの登録 / Record individually approved payments",
}

function escape(value: string) {
  return value.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`)
}

function consentPage(details: ConsentDescription, handle: string) {
  const requested = details.scope.filter(isScope)
  const options = requested.length ? requested : scopes
  return `<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Burneto | 連携の許可</title><main>
<h1>Burneto への連携 / Connect to Burneto</h1>
<p>連携先 / Client: <strong>${escape(details.clientName)}</strong></p>
<p>${details.clientDomain ? `公開元 / Publisher: ${escape(details.clientDomain)}` : "アプリ名は登録者の申告です / The client name is self-reported."}</p>
<p>接続先 / Redirect destination: <strong>${escape(details.redirectHost)}</strong></p>
${details.redirectIsLoopback ? "<p>自分で起動したローカルアプリの場合のみ続行してください / Continue only for a local app you started.</p>" : ""}
<form method="post" action="/authorize"><input type="hidden" name="handle" value="${escape(handle)}">
<fieldset><legend>許可する操作 / Permissions</legend>${options.map((scope) => `<p><label><input type="checkbox" name="scope" value="${scope}" checked> ${escape(scopeLabels[scope])}</label></p>`).join("")}</fieldset>
<p>編集・削除・一括登録は許可されません / Editing, deletion and bulk registration are not permitted.</p>
<button name="decision" value="approve">許可してログイン / Allow and sign in</button> <button name="decision" value="deny">拒否 / Deny</button></form></main></html>`
}

async function sha256(value: string) {
  const bytes = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
  )
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "")
}

function loginUrl(env: AuthEnv, callback: URL, challenge: string) {
  const url = new URL("/auth/v1/authorize", env.SUPABASE_URL)
  url.search = new URLSearchParams({
    provider: "google",
    redirect_to: callback.href,
    code_challenge: challenge,
    code_challenge_method: "s256",
  }).toString()
  return url.href
}

function redirectResponse(headers: Headers, location: string) {
  headers.set("Location", location)
  headers.set("Cache-Control", "no-store")
  headers.set("Referrer-Policy", "no-referrer")
  return new Response(null, { status: 302, headers })
}

async function exchangeCode(
  env: AuthEnv,
  code: string,
  verifier: string,
): Promise<Omit<GrantProps, "clientName"> | null> {
  const response = await fetch(new URL("/auth/v1/token?grant_type=pkce", env.SUPABASE_URL), {
    method: "POST",
    headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ auth_code: code, code_verifier: verifier }),
  })
  if (!response.ok) return null
  const data: {
    access_token?: string
    refresh_token?: string
    expires_in?: number
    user?: { id?: string }
  } = await response.json()
  if (
    typeof data.access_token !== "string" ||
    typeof data.refresh_token !== "string" ||
    typeof data.expires_in !== "number" ||
    typeof data.user?.id !== "string"
  )
    return null
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    userId: data.user.id,
    expiresAt: Math.floor(Date.now() / 1000) + data.expires_in,
  }
}

export async function refreshGrant(env: AuthEnv, grant: GrantProps): Promise<GrantProps> {
  const { data, error } = await client(env).auth.refreshSession({
    refresh_token: grant.refreshToken,
  })
  if (error || !data.session || !data.user || data.user.id !== grant.userId) {
    if (error && (!error.status || error.status >= 500 || error.status === 429))
      throw new OAuthError("temporarily_unavailable", {
        description: "Authorization temporarily unavailable",
        statusCode: 503,
      })
    throw new OAuthError("invalid_grant", { description: "Authorization is no longer valid" })
  }
  if (!(await authorizeAccount(env, data.session.access_token, grant.userId)))
    throw new OAuthError("invalid_grant", { description: "Authorization is no longer valid" })
  return {
    userId: grant.userId,
    clientName: grant.clientName,
    accessToken: data.session.access_token,
    refreshToken: data.session.refresh_token,
    expiresAt: data.session.expires_at ?? Math.floor(Date.now() / 1000) + data.session.expires_in,
  }
}

export async function authorizationPage(request: Request, env: AuthEnv, oauth: OAuthHelpers) {
  const url = new URL(request.url)
  try {
    if (url.pathname === "/authorize" && request.method === "GET") {
      const parsed = await oauth.parseAuthRequest(request)
      const details = await oauth.describeConsent(parsed)
      const consent = await oauth.beginConsent(parsed)
      consent.headers.set("Content-Type", "text/html; charset=utf-8")
      // 同一オリジンのフォームPOSTでOriginを保ち、認可URLのクエリは送らない。
      consent.headers.set("Referrer-Policy", "strict-origin")
      return new Response(consentPage(details, consent.handle), { headers: consent.headers })
    }
    if (url.pathname === "/authorize" && request.method === "POST") {
      const form = await request.formData()
      const handle = form.get("handle")
      if (typeof handle !== "string") return new Response("Invalid request", { status: 400 })
      const selected = form
        .getAll("scope")
        .filter((value): value is string => typeof value === "string")
      if (form.get("decision") !== "approve" || !selected.length) {
        const denied = await oauth.denyConsent(request, handle)
        denied.headers.set("Referrer-Policy", "no-referrer")
        return new Response(null, { status: 302, headers: denied.headers })
      }
      if (!selected.every(isScope)) return new Response("Invalid permissions", { status: 400 })
      const approved = await oauth.approveConsent(request, handle, { scope: selected })
      const verifier = crypto.randomUUID() + crypto.randomUUID()
      const upstream = await oauth.beginUpstream(approved.request, {
        data: { verifier },
        headers: approved.headers,
      })
      const callback = new URL("/callback", url.origin)
      callback.searchParams.set("state", upstream.state)
      return redirectResponse(upstream.headers, loginUrl(env, callback, await sha256(verifier)))
    }
    if (url.pathname === "/callback" && request.method === "GET") {
      const upstream = await oauth.finishUpstream<{ verifier: string }>(request)
      const code = url.searchParams.get("code")
      const grant =
        code && !url.searchParams.has("error")
          ? await exchangeCode(env, code, upstream.data.verifier)
          : null
      if (!grant || !(await authorizeAccount(env, grant.accessToken, grant.userId))) {
        return redirectResponse(
          upstream.headers,
          authorizationErrorRedirect(upstream.request, "access_denied"),
        )
      }
      const details = await oauth.describeConsent(upstream.request)
      const { redirectTo } = await oauth.completeAuthorization({
        request: upstream.request,
        userId: grant.userId,
        metadata: {},
        scope: upstream.request.scope,
        props: {
          ...grant,
          clientName: details.clientName.slice(0, 256) || details.clientId.slice(0, 256),
        },
        // DBで新grantの発行が確定するまで既存の連携を解除しない。
        revokeExistingGrants: false,
      })
      return redirectResponse(upstream.headers, redirectTo)
    }
    return new Response("Not Found", { status: 404 })
  } catch (error) {
    if (error instanceof AuthorizationError)
      return new Response(
        "Authorization request expired or invalid. Start again. / 連携をやり直してください。",
        { status: 400, headers: { "Cache-Control": "no-store" } },
      )
    return new Response("Authorization temporarily unavailable", {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    })
  }
}

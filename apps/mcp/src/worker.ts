import {
  GrantType,
  OAuthProvider,
  OAuthError,
  insufficientScope,
  type OAuthHelpers,
  type OAuthResourceContext,
} from "@cloudflare/workers-oauth-provider"
import {
  createMcpHandler,
  hostHeaderValidationResponse,
  localhostAllowedHostnames,
  McpServer,
  originValidationResponse,
} from "@modelcontextprotocol/server"

import {
  authorizationPage,
  authorizeAccount,
  refreshGrant,
  scopes,
  type AuthEnv,
  isGrantProps,
  isSessionProps,
  isConnectionActive,
  registerConnection,
  type AuthorizedSessionProps,
} from "./auth"
import { registerHouseholdTools } from "./household-tools"
import { reportFailure } from "./monitoring"
import { registerPaymentDeletionTools } from "./payment-deletion-tools"
import { registerPaymentTools } from "./payment-tools"
import { registerPaymentUpdateTools } from "./payment-update-tools"

export type Env = AuthEnv & {
  OAUTH_KV: KVNamespace
  OAUTH_PROVIDER?: OAuthHelpers
  MCP_PREVIEW_ORIGIN?: string
  MCP_PUBLIC_ORIGIN?: string
  MCP_EDGE_LIMIT: RateLimit
  MCP_USER_LIMIT: RateLimit
}
function configuredHostnames(env: Env): string[] {
  if (env.MCP_PUBLIC_ORIGIN !== undefined) {
    if (env.MCP_PREVIEW_ORIGIN || env.MCP_PUBLIC_ORIGIN !== "https://mcp.burneto.com") return []
    return ["mcp.burneto.com"]
  }
  if (!env.MCP_PREVIEW_ORIGIN) return localhostAllowedHostnames()
  if (
    !/^https:\/\/pr-[1-9][0-9]*-burneto-mcp-dev\.coursek8814\.workers\.dev$/u.test(
      env.MCP_PREVIEW_ORIGIN,
    )
  )
    return []
  return [new URL(env.MCP_PREVIEW_ORIGIN).hostname]
}

async function enforceLimit(binding: RateLimit, key: string): Promise<Response | undefined> {
  try {
    if ((await binding.limit({ key })).success) return undefined
    reportFailure("rate_limit")
    return new Response("Too many requests", {
      status: 429,
      headers: { "Retry-After": "60", "Cache-Control": "no-store" },
    })
  } catch {
    reportFailure("rate_limit")
    return new Response("Service temporarily unavailable", { status: 503 })
  }
}

function isAuthorizedContext(
  context: ExecutionContext,
): context is OAuthResourceContext<AuthorizedSessionProps> {
  if (
    !isSessionProps(context.props) ||
    !("grantId" in context.props) ||
    typeof context.props.grantId !== "string" ||
    !("auth" in context) ||
    typeof context.auth !== "object" ||
    context.auth === null
  )
    return false
  const auth = context.auth
  return (
    "scope" in auth &&
    Array.isArray(auth.scope) &&
    "userId" in auth &&
    typeof auth.userId === "string" &&
    "audience" in auth &&
    typeof auth.audience === "string" &&
    "token" in auth &&
    typeof auth.token === "string"
  )
}

// 家計簿機能を追加するときも、OAuth scopeと既存DBの本人権限を両方適用する。
function provider(origin: string) {
  return new OAuthProvider<Env>({
    apiRoute: "/mcp",
    resourceMetadata: { resource: `${origin}/mcp`, authorization_servers: [origin] },
    authorizeEndpoint: "/authorize",
    tokenEndpoint: "/oauth/token",
    clientRegistrationEndpoint: "/oauth/register",
    scopesSupported: [...scopes],
    clientIdMetadataDocumentEnabled: false,
    // SDK既定のonErrorはdescriptionをログに出すため使わない。
    onError: () => {},

    apiHandler: {
      async fetch(request, env, context) {
        if (!isAuthorizedContext(context)) return new Response("Unauthorized", { status: 401 })
        const ctx = context
        if (new URL(request.url).pathname !== "/mcp")
          return new Response("Not Found", { status: 404 })
        const session = ctx.props
        if (!ctx.auth.scope.some((scope) => scopes.some((supported) => supported === scope)))
          return insufficientScope(ctx.auth, [...scopes])
        const limited = await enforceLimit(env.MCP_USER_LIMIT, `${origin}:${ctx.auth.userId}`)
        if (limited) return limited
        let authorized = false
        try {
          authorized = Boolean(
            session &&
            ctx.auth.userId === session.userId &&
            session.expiresAt > Date.now() / 1000 &&
            (await authorizeAccount(env, session.accessToken, session.userId)) &&
            (await isConnectionActive(env, session.accessToken, session.grantId, ctx.auth.scope)),
          )
        } catch {
          return new Response("Authorization temporarily unavailable", { status: 503 })
        }
        if (!authorized) {
          return new Response("Unauthorized", {
            status: 401,
            headers: {
              "WWW-Authenticate": `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource/mcp"`,
            },
          })
        }
        const handler = createMcpHandler(
          () => {
            const server = new McpServer(
              { name: "burneto", version: "0.0.0" },
              { capabilities: { tools: {} } },
            )
            if (ctx.auth.scope.includes("household:read"))
              registerHouseholdTools(server, env, session.accessToken)
            if (ctx.auth.scope.includes("payments:create"))
              registerPaymentTools(server, env, session)
            if (ctx.auth.scope.includes("payments:update"))
              registerPaymentUpdateTools(server, env, session)
            if (ctx.auth.scope.includes("payments:delete"))
              registerPaymentDeletionTools(server, env, session)
            return server
          },
          { legacy: "stateless" },
        )
        return handler.fetch(request)
      },
    },
    defaultHandler: {
      async fetch(request, env) {
        if (!env.OAUTH_PROVIDER) return new Response("Authorization unavailable", { status: 503 })
        return authorizationPage(request, env, env.OAUTH_PROVIDER)
      },
    },
    tokenExchangeCallback: async ({
      grantType,
      props,
      userId,
      env,
      grantId,
      clientId,
      scope,
      requestedScope,
    }) => {
      const previous: unknown = props
      if (!isGrantProps(previous) || previous.userId !== userId)
        throw new OAuthError("invalid_grant", { description: "Authorization is no longer valid" })
      const grant =
        grantType === GrantType.REFRESH_TOKEN ? await refreshGrant(env, previous) : previous
      const expiresIn = Math.floor(grant.expiresAt - Date.now() / 1000) - 5
      if (expiresIn < 60 || !(await authorizeAccount(env, grant.accessToken, grant.userId)))
        throw new OAuthError("invalid_grant", { description: "Authorization is no longer valid" })
      if (grantType === GrantType.AUTHORIZATION_CODE)
        await registerConnection(env, grant, grantId, clientId, scope)
      else if (!(await isConnectionActive(env, grant.accessToken, grantId, requestedScope)))
        throw new OAuthError("invalid_grant", { description: "Authorization is no longer valid" })
      const session: AuthorizedSessionProps = {
        userId: grant.userId,
        accessToken: grant.accessToken,
        expiresAt: grant.expiresAt,
        grantId,
      }
      return {
        newProps: grant,
        accessTokenProps: session,
        accessTokenTTL: Math.min(expiresIn, 3600),
      }
    },
  })
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const allowedHostnames = configuredHostnames(env)
    const rejected =
      hostHeaderValidationResponse(request, allowedHostnames) ??
      originValidationResponse(request, allowedHostnames)
    if (rejected) return rejected
    const url = new URL(request.url)
    if (!allowedHostnames.includes(url.hostname)) return new Response("Forbidden", { status: 403 })
    const hostedOrigin = env.MCP_PUBLIC_ORIGIN ?? env.MCP_PREVIEW_ORIGIN
    if (hostedOrigin && url.origin !== hostedOrigin)
      return new Response("Forbidden", { status: 403 })
    if (!env.SUPABASE_URL || !env.SUPABASE_PUBLISHABLE_KEY)
      return new Response("Authorization unavailable", { status: 503 })
    const limited = await enforceLimit(
      env.MCP_EDGE_LIMIT,
      `${url.origin}:${request.headers.get("CF-Connecting-IP") ?? "unknown"}`,
    )
    if (limited) return limited
    try {
      const response = await provider(url.origin).fetch(request, env, ctx)
      if (response.status >= 500) reportFailure("request")
      return response
    } catch {
      reportFailure("request")
      return new Response("Service temporarily unavailable", { status: 503 })
    }
  },
}

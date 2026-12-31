import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"

import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { Miniflare, Response as WorkerResponse } from "miniflare"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

const origin = "http://localhost:8787"
const endpoint = new URL("/mcp", origin)
const userId = "23900000-0000-0000-0000-000000000001"
const upstreamToken = "synthetic-upstream-access"
const upstreamRefresh = "synthetic-upstream-refresh"
const redirectUri = "http://127.0.0.1:12345/callback"
const verifier = "test-pkce-verifier-abcdefghijklmnopqrstuvwxyz-123456789"
const challenge = createHash("sha256").update(verifier).digest("base64url")
let accountActive = true
const connections = new Map<string, string[]>()
let lastGrantId = ""
let accessLifetime = 3600
let householdFailure = false
let householdRequests = 0
let accountRequests = 0
const searchRequests: Record<string, unknown>[] = []
const paymentOperation = "23930000-0000-4000-8000-000000000003"
const paymentUpdateOperation = "24160000-0000-4000-8000-000000000001"
const paymentUpdateRpcCalls: { name: string; args: Record<string, unknown> }[] = []
const deletionOperation = "24170000-0000-4000-8000-000000000001"
const deletionRpcCalls: { name: string; args: Record<string, unknown> }[] = []
const paymentRpcCalls: { name: string; args: Record<string, unknown> }[] = []
const accessibleBooks = [
  { id: 11, name: "家計簿" },
  { id: 12, name: "家計簿" },
]
const firstBookCategories = [{ id: 101, name: "食費", emoji: "🍚" }]
let mf: Miniflare

beforeAll(async () => {
  mf = new Miniflare({
    workers: [
      {
        config: {
          name: "burneto-mcp-test",
          compatibilityDate: "2026-12-30",
          compatibilityFlags: ["nodejs_compat"],
          manifest: {
            mainModule: "index.js",
            modules: {
              "index.js": {
                type: "esm",
                contents: readFileSync(
                  ".cloudflare/output/v1/workers/default/bundle/index.js",
                  "utf8",
                ),
              },
            },
          },
          env: {
            OAUTH_KV: { type: "kv" },
            MCP_EDGE_LIMIT: {
              type: "rate-limit",
              namespace: "23970101",
              simple: { limit: 300, period: 60 },
            },
            MCP_USER_LIMIT: {
              type: "rate-limit",
              namespace: "23970102",
              simple: { limit: 120, period: 60 },
            },
            SUPABASE_URL: { type: "text", value: "https://auth.example.test" },
            SUPABASE_PUBLISHABLE_KEY: { type: "text", value: "test-key" },
          },
        },
        dev: {
          outboundService: {
            type: "fetcher",
            handler: async (request) => {
              const url = new URL(request.url)
              if (url.origin !== "https://auth.example.test")
                return new WorkerResponse(null, { status: 502 })
              if (
                url.pathname === "/auth/v1/token" &&
                url.searchParams.get("grant_type") === "pkce"
              ) {
                const body = (await request.json()) as { auth_code: string; code_verifier: string }
                if (body.auth_code !== "valid-code" || !body.code_verifier)
                  return new WorkerResponse(null, { status: 400 })
                return WorkerResponse.json({
                  access_token: upstreamToken,
                  refresh_token: upstreamRefresh,
                  expires_in: accessLifetime,
                  user: { id: userId },
                })
              }
              if (
                url.pathname === "/auth/v1/token" &&
                url.searchParams.get("grant_type") === "refresh_token"
              ) {
                const body = (await request.json()) as { refresh_token: string }
                if (body.refresh_token !== upstreamRefresh)
                  return WorkerResponse.json({ message: "Invalid refresh token" }, { status: 400 })
                return WorkerResponse.json({
                  access_token: upstreamToken,
                  refresh_token: "rotated-upstream-refresh",
                  token_type: "bearer",
                  expires_in: 3600,
                  user: {
                    id: userId,
                    aud: "authenticated",
                    app_metadata: {},
                    user_metadata: {},
                    created_at: "2026-12-30T00:00:00Z",
                  },
                })
              }
              if (request.headers.get("Authorization") !== `Bearer ${upstreamToken}`)
                return new WorkerResponse(null, { status: 401 })
              if (url.pathname === "/auth/v1/user") {
                accountRequests++
                return WorkerResponse.json({
                  id: userId,
                  aud: "authenticated",
                  app_metadata: {},
                  user_metadata: {},
                  created_at: "2026-12-30T00:00:00Z",
                })
              }
              if (url.pathname === "/rest/v1/books") {
                householdRequests++
                if (request.method !== "GET") return new WorkerResponse(null, { status: 405 })
                if (householdFailure)
                  return WorkerResponse.json({ message: "Data API failed" }, { status: 500 })
                if (url.searchParams.get("select") === "id,name")
                  return WorkerResponse.json(accessibleBooks)
                if (url.searchParams.get("select") === "id,name,categories(id,name,emoji)") {
                  const selected = accessibleBooks.find(
                    ({ id }) => url.searchParams.get("id") === `eq.${id}`,
                  )
                  return WorkerResponse.json(
                    selected
                      ? [{ ...selected, categories: selected.id === 11 ? firstBookCategories : [] }]
                      : [],
                  )
                }
                return new WorkerResponse(null, { status: 400 })
              }
              if (url.pathname === "/rest/v1/rpc/search_mcp_payments") {
                householdRequests++
                const args = (await request.json()) as Record<string, unknown>
                searchRequests.push(args)
                if (householdFailure)
                  return WorkerResponse.json({ message: "Data API failed" }, { status: 500 })
                const selected = accessibleBooks.find(({ id }) => id === args.p_book_id)
                if (!selected) return WorkerResponse.json({ code: "42501" }, { status: 403 })
                if (args.p_category_id === 999)
                  return WorkerResponse.json({ code: "22023" }, { status: 400 })
                return WorkerResponse.json({
                  book: selected,
                  payments:
                    args.p_note_query === "missing"
                      ? []
                      : [
                          {
                            id: 42,
                            date: "2026-12-31",
                            amount: 850,
                            categoryId: null,
                            categoryName: null,
                            note: "昼食",
                          },
                        ],
                  nextCursor: null,
                })
              }
              if (url.pathname === "/rest/v1/rpc/get_mcp_category_summary") {
                householdRequests++
                const args = (await request.json()) as { p_book_id: number; p_month: string }
                if (householdFailure)
                  return WorkerResponse.json({ message: "Data API failed" }, { status: 500 })
                const selected = accessibleBooks.find(({ id }) => id === args.p_book_id)
                if (!selected) return WorkerResponse.json({ code: "42501" }, { status: 403 })
                const total = args.p_month === "2026-12-01" ? 850 : 0
                return WorkerResponse.json({
                  book: selected,
                  categories: [
                    ...(selected.id === 11
                      ? [
                          {
                            categoryId: 101,
                            categoryName: "食費",
                            categoryEmoji: "🍚",
                            kind: "category",
                            totalAmount: total,
                            budgetStatus: "amount",
                            budgetAmount: 0,
                            budgetDifference: -total,
                          },
                        ]
                      : []),
                    {
                      categoryId: null,
                      categoryName: null,
                      categoryEmoji: null,
                      kind: "uncategorized",
                      totalAmount: total,
                      budgetStatus: "unset",
                      budgetAmount: null,
                      budgetDifference: null,
                    },
                  ],
                })
              }
              if (url.pathname === "/rest/v1/rpc/get_mcp_monthly_summary") {
                householdRequests++
                const args = (await request.json()) as { p_book_id: number; p_month: string }
                if (householdFailure)
                  return WorkerResponse.json({ message: "Data API failed" }, { status: 500 })
                const selected = accessibleBooks.find(({ id }) => id === args.p_book_id)
                if (!selected) return WorkerResponse.json({ code: "42501" }, { status: 403 })
                const amounts =
                  args.p_month === "2026-12-01"
                    ? {
                        budgetStatus: "amount",
                        budgetAmount: 0,
                        totalExpenditures: 850,
                        remainingAmount: -850,
                      }
                    : {
                        budgetStatus: "unset",
                        budgetAmount: null,
                        totalExpenditures: 0,
                        remainingAmount: null,
                      }
                return WorkerResponse.json({ book: selected, ...amounts })
              }
              if (
                [
                  "/rest/v1/rpc/prepare_mcp_payment",
                  "/rest/v1/rpc/confirm_mcp_payment",
                  "/rest/v1/rpc/cancel_mcp_payment",
                ].includes(url.pathname)
              ) {
                const name = url.pathname.split("/").pop()!
                const args = (await request.json()) as Record<string, unknown>
                paymentRpcCalls.push({ name, args })
                if (name === "prepare_mcp_payment")
                  return WorkerResponse.json({
                    operation_id: paymentOperation,
                    expires_at: "2026-12-31T00:10:00+00:00",
                    book_name: "家計簿",
                    category_name: null,
                  })
                if (name === "cancel_mcp_payment") return WorkerResponse.json(true)
                if (args.p_operation_id !== paymentOperation || args.p_amount !== 850)
                  return WorkerResponse.json(
                    { code: "22023", message: "Confirmation changed" },
                    { status: 400 },
                  )
                return WorkerResponse.json(123)
              }
              if (
                [
                  "/rest/v1/rpc/prepare_mcp_payment_update",
                  "/rest/v1/rpc/confirm_mcp_payment_update",
                  "/rest/v1/rpc/cancel_mcp_payment_update",
                ].includes(url.pathname)
              ) {
                const name = url.pathname.split("/").pop()!
                const args = (await request.json()) as Record<string, unknown>
                paymentUpdateRpcCalls.push({ name, args })
                if (name === "cancel_mcp_payment_update") return WorkerResponse.json(true)
                const before = { date: "2027-01-01", amount: 850, categoryId: 101, note: "Lunch" }
                if (name === "prepare_mcp_payment_update")
                  return WorkerResponse.json({
                    operation_id: paymentUpdateOperation,
                    expires_at: "2027-01-01T00:10:00+00:00",
                    book_name: "家計簿",
                    before,
                    after: { ...before, ...(args.p_changes as Record<string, unknown>) },
                    before_category_name: "食費",
                    after_category_name: "食費",
                  })
                if (
                  args.p_operation_id !== paymentUpdateOperation ||
                  (args.p_changes as { date: string }).date !== "2026-12-31"
                )
                  return WorkerResponse.json(
                    { code: "22023", message: "Confirmation changed" },
                    { status: 400 },
                  )
                return WorkerResponse.json(args.p_payment_id)
              }
              if (
                [
                  "/rest/v1/rpc/prepare_mcp_payment_deletion",
                  "/rest/v1/rpc/confirm_mcp_payment_deletion",
                  "/rest/v1/rpc/cancel_mcp_payment_deletion",
                ].includes(url.pathname)
              ) {
                const name = url.pathname.split("/").pop()!
                const args = (await request.json()) as Record<string, unknown>
                deletionRpcCalls.push({ name, args })
                if (!connections.get(String(args.p_grant_id))?.includes("payments:delete"))
                  return WorkerResponse.json({ code: "42501" }, { status: 403 })
                if (name === "cancel_mcp_payment_deletion") return WorkerResponse.json(true)
                if (args.p_book_id !== 11 || args.p_payment_id !== 42)
                  return WorkerResponse.json({ code: "22023" }, { status: 400 })
                if (name === "prepare_mcp_payment_deletion")
                  return WorkerResponse.json({
                    operationId: deletionOperation,
                    expiresAt: "2027-01-01T00:10:00+00:00",
                    bookId: 11,
                    bookName: "家計簿",
                    payment: {
                      id: 42,
                      date: "2026-12-31",
                      amount: 850,
                      categoryId: null,
                      categoryName: null,
                      note: "昼食",
                    },
                  })
                if (args.p_operation_id !== deletionOperation)
                  return WorkerResponse.json({ code: "22023" }, { status: 400 })
                return WorkerResponse.json(42)
              }
              if (url.pathname === "/rest/v1/rpc/register_mcp_connection") {
                const body = (await request.json()) as { p_grant_id: string; p_scopes: string[] }
                lastGrantId = body.p_grant_id
                connections.set(lastGrantId, body.p_scopes)
                return WorkerResponse.json(null)
              }
              if (url.pathname === "/rest/v1/rpc/is_mcp_connection_active") {
                const body = (await request.json()) as { p_grant_id: string; p_scopes: string[] }
                const permitted = connections.get(body.p_grant_id)
                return WorkerResponse.json(
                  Boolean(permitted && body.p_scopes.every((scope) => permitted.includes(scope))),
                )
              }
              if (url.pathname === "/rest/v1/rpc/get_authenticated_user_id")
                return accountActive
                  ? WorkerResponse.json(1)
                  : WorkerResponse.json(
                      { code: "42501", message: "Account is unavailable." },
                      { status: 403 },
                    )
              return new WorkerResponse(null, { status: 404 })
            },
          },
        },
      },
    ],
  })
  await mf.ready
}, 30000)
afterAll(async () => {
  await mf?.dispose()
})

async function dispatch(path: string | URL, init?: RequestInit) {
  const url = new URL(path, origin)
  const headers = new Headers(init?.headers)
  headers.set("host", url.host)
  return mf.dispatchFetch(url, {
    method: init?.method,
    headers: Object.fromEntries(headers),
    body: init?.body as string | undefined,
    redirect: "manual",
  })
}

function cookies(response: Awaited<ReturnType<typeof dispatch>>) {
  return response.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ")
}

async function form(path: string | URL, values: Record<string, string | string[]>, cookie = "") {
  return dispatch(path, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Cookie: cookie,
      ...(path === "/authorize" ? { Origin: origin } : {}),
    },
    body: new URLSearchParams(
      Object.entries(values).flatMap(([key, value]) =>
        (Array.isArray(value) ? value : [value]).map((item) => [key, item]),
      ),
    ).toString(),
  })
}

async function startConsent(requestedScope = "household:read payments:create") {
  const registration = await dispatch("/oauth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_name: "Test <AI>",
      redirect_uris: [redirectUri],
      token_endpoint_auth_method: "none",
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
    }),
  })
  expect(registration.status).toBe(201)
  const { client_id: clientId } = (await registration.json()) as { client_id: string }
  const authorizeUrl = new URL("/authorize", origin)
  authorizeUrl.search = new URLSearchParams({
    client_id: clientId,
    response_type: "code",
    redirect_uri: redirectUri,
    code_challenge: challenge,
    code_challenge_method: "S256",
    state: "client-state",
    scope: requestedScope,
    resource: endpoint.href,
  }).toString()
  const response = await dispatch(authorizeUrl)
  expect(response.headers.get("Referrer-Policy")).toBe("strict-origin")
  expect(response.status).toBe(200)
  const html = await response.text()
  expect(html).toContain("Test &#60;AI&#62;")
  for (const scope of requestedScope.split(" ")) expect(html).toContain(`value="${scope}"`)
  for (const scope of ["payments:update", "payments:delete"]) {
    if (requestedScope.includes(scope)) {
      expect(html).toContain(`name="scope" value="${scope}">`)
      expect(html).not.toContain(`value="${scope}" checked`)
    } else expect(html).not.toContain(`name="scope" value="${scope}"`)
  }
  const handle = html.match(/name="handle" value="([^"]+)"/)?.[1]
  expect(handle).toBeTruthy()
  return { clientId, handle: handle!, cookie: cookies(response) }
}

async function authorizationCode(scope = "household:read") {
  const consent = await startConsent(scope)
  const approved = await form(
    "/authorize",
    { handle: consent.handle, decision: "approve", scope: scope.split(" ") },
    consent.cookie,
  )
  expect(approved.status).toBe(302)
  expect(approved.headers.get("Referrer-Policy")).toBe("no-referrer")
  const upstream = new URL(approved.headers.get("location")!)
  expect(upstream.origin).toBe("https://auth.example.test")
  const callback = new URL(upstream.searchParams.get("redirect_to")!)
  callback.searchParams.set("code", "valid-code")
  const upstreamCookie = cookies(approved)
  expect((await dispatch(callback)).status).toBe(400)
  const completed = await dispatch(callback, { headers: { Cookie: upstreamCookie } })
  expect(completed.status).toBe(302)
  const destination = new URL(completed.headers.get("location")!)
  expect(destination.origin + destination.pathname).toBe(redirectUri)
  expect(destination.searchParams.get("state")).toBe("client-state")
  const code = destination.searchParams.get("code")!
  expect(code).toBeTruthy()
  return { clientId: consent.clientId, code }
}

async function exchange({ clientId, code }: { clientId: string; code: string }) {
  return form("/oauth/token", {
    grant_type: "authorization_code",
    client_id: clientId,
    code,
    code_verifier: verifier,
    redirect_uri: redirectUri,
    resource: endpoint.href,
  })
}

async function authorize(scope = "household:read") {
  const authorization = await authorizationCode(scope)
  const tokens = await exchange(authorization)
  expect(tokens.status).toBe(200)
  const result = (await tokens.json()) as {
    access_token: string
    refresh_token: string
    scope: string
  }
  expect(result.scope).toBe(scope)
  expect(result.access_token).not.toBe(upstreamToken)
  expect(result.refresh_token).not.toBe(upstreamRefresh)
  return { ...result, clientId: authorization.clientId }
}

function connectClient(token: string, mode: "legacy" | "auto") {
  const client = new Client(
    { name: "burneto-test", version: "0.0.0" },
    { versionNegotiation: { mode } },
  )
  const transport = new StreamableHTTPClientTransport(endpoint, {
    fetch: async (input, init) => {
      const request = new Request(input, init)
      request.headers.set("Authorization", `Bearer ${token}`)
      const response = await dispatch(request.url, {
        method: request.method,
        headers: request.headers,
        body: request.body ? await request.text() : undefined,
      })
      return new Response(await response.text(), {
        status: response.status,
        headers: Object.fromEntries(response.headers),
      })
    },
  })
  return { client, transport }
}

describe("MCP OAuth認可", () => {
  it("未認証・無効トークンでは接続できず、OAuthを発見できる", async () => {
    const response = await dispatch(endpoint)
    expect(response.status).toBe(401)
    expect(response.headers.get("www-authenticate")).toContain("oauth-protected-resource/mcp")
    const metadata = await dispatch("/.well-known/oauth-protected-resource/mcp")
    expect(await metadata.json()).toMatchObject({
      resource: endpoint.href,
      authorization_servers: [origin],
    })
    expect(
      (await dispatch(endpoint, { headers: { Authorization: "Bearer invalid" } })).status,
    ).toBe(401)
  })

  it("拒否は認可コードを発行せず、別ブラウザからの承認を拒否する", async () => {
    const consent = await startConsent()
    expect(
      (
        await form("/authorize", {
          handle: consent.handle,
          decision: "approve",
          scope: "household:read",
        })
      ).status,
    ).toBe(400)
    const denied = await form(
      "/authorize",
      { handle: consent.handle, decision: "deny" },
      consent.cookie,
    )
    expect(denied.status).toBe(302)
    expect(denied.headers.get("Referrer-Policy")).toBe("no-referrer")
    const destination = new URL(denied.headers.get("location")!)
    expect(destination.searchParams.get("error")).toBe("access_denied")
    expect(destination.searchParams.has("code")).toBe(false)
  })

  it("許可されたクライアントが初期化・再接続でき、アカウント停止後は拒否される", async () => {
    const { access_token: token } = await authorize()
    for (const mode of ["legacy", "auto"] as const) {
      const { client, transport } = connectClient(token, mode)
      try {
        await client.connect(transport)
        expect(client.getServerVersion()?.name).toBe("burneto")
        expect((await client.listTools()).tools.map(({ name }) => name)).toEqual([
          "list_books",
          "list_categories",
          "get_monthly_summary",
          "get_category_summary",
          "search_payments",
        ])
      } finally {
        await client.close()
      }
    }
    accountActive = false
    try {
      expect(
        (await dispatch(endpoint, { headers: { Authorization: `Bearer ${token}` } })).status,
      ).toBe(401)
    } finally {
      accountActive = true
    }
  })

  it("本人が利用できる帳簿と指定帳簿のカテゴリをIDで識別し、空・権限外・取得失敗を区別する", async () => {
    const { access_token: token } = await authorize()
    const { client, transport } = connectClient(token, "auto")
    try {
      await client.connect(transport)
      expect(await client.callTool({ name: "list_books", arguments: {} })).toMatchObject({
        structuredContent: { books: accessibleBooks },
      })
      expect(
        await client.callTool({ name: "list_categories", arguments: { bookId: 11 } }),
      ).toMatchObject({
        structuredContent: { book: accessibleBooks[0], categories: firstBookCategories },
      })
      expect(
        await client.callTool({ name: "list_categories", arguments: { bookId: 12 } }),
      ).toMatchObject({ structuredContent: { book: accessibleBooks[1], categories: [] } })
      expect(
        await client.callTool({ name: "list_categories", arguments: { bookId: 999 } }),
      ).toMatchObject({ isError: true })
      householdFailure = true
      expect(await client.callTool({ name: "list_books", arguments: {} })).toMatchObject({
        isError: true,
      })
      expect(
        await client.callTool({ name: "list_categories", arguments: { bookId: 11 } }),
      ).toMatchObject({ isError: true })
    } finally {
      householdFailure = false
      await client.close()
    }
  })

  it("月次集計は対象月と帳簿を指定し、予算ゼロ・未設定・権限外・失敗を区別する", async () => {
    const { access_token: token } = await authorize()
    const { client, transport } = connectClient(token, "auto")
    const summary = async (bookId: number, month: string) =>
      client.callTool({ name: "get_monthly_summary", arguments: { bookId, month } })
    try {
      await client.connect(transport)
      expect(await summary(11, "2026-12")).toMatchObject({
        structuredContent: {
          book: accessibleBooks[0],
          month: "2026-12",
          budgetStatus: "amount",
          budgetAmount: 0,
          totalExpenditures: 850,
          remainingAmount: -850,
        },
      })
      expect(await summary(12, "2028-02")).toMatchObject({
        structuredContent: {
          book: accessibleBooks[1],
          month: "2028-02",
          budgetStatus: "unset",
          budgetAmount: null,
          totalExpenditures: 0,
          remainingAmount: null,
        },
      })
      expect(await summary(999, "2026-12")).toMatchObject({ isError: true })
      const before = householdRequests
      for (const invalid of ["2026-13", "2021-12", "2033-01", "2026-1"]) {
        expect(await summary(11, invalid)).toMatchObject({ isError: true })
      }
      expect(householdRequests).toBe(before)
      householdFailure = true
      expect(await summary(11, "2026-12")).toMatchObject({ isError: true })
    } finally {
      householdFailure = false
      await client.close()
    }
  })

  it("カテゴリ集計は月・帳簿を区別し、未分類と予算なしを返す", async () => {
    const { access_token: token } = await authorize()
    const { client, transport } = connectClient(token, "auto")
    const summary = async (bookId: number, month: string) =>
      client.callTool({ name: "get_category_summary", arguments: { bookId, month } })
    try {
      await client.connect(transport)
      expect(await summary(11, "2026-12")).toMatchObject({
        structuredContent: {
          book: accessibleBooks[0],
          month: "2026-12",
          categories: [
            {
              categoryId: 101,
              categoryName: "食費",
              totalAmount: 850,
              budgetStatus: "amount",
              budgetAmount: 0,
              budgetDifference: -850,
            },
            {
              categoryId: null,
              kind: "uncategorized",
              totalAmount: 850,
              budgetStatus: "unset",
              budgetDifference: null,
            },
          ],
        },
      })
      expect(await summary(11, "2026-11")).toMatchObject({
        structuredContent: {
          month: "2026-11",
          categories: [{ totalAmount: 0 }, { totalAmount: 0 }],
        },
      })
      expect(await summary(12, "2026-12")).toMatchObject({
        structuredContent: { book: accessibleBooks[1], categories: [{ kind: "uncategorized" }] },
      })
      expect(await summary(999, "2026-12")).toMatchObject({ isError: true })
      const before = householdRequests
      expect(await summary(11, "2026-13")).toMatchObject({ isError: true })
      expect(householdRequests).toBe(before)
      householdFailure = true
      expect(await summary(11, "2026-12")).toMatchObject({ isError: true })
    } finally {
      householdFailure = false
      await client.close()
    }
  })

  it("支払い検索は条件・カーソルを本人JWTで渡し、空・不正・権限外・取得失敗を区別する", async () => {
    const { access_token: token } = await authorize()
    const { client, transport } = connectClient(token, "auto")
    const conditions = { bookId: 11, startDate: "2026-12-01", endDate: "2026-12-31" }
    const search = async (args: Record<string, unknown>) =>
      client.callTool({ name: "search_payments", arguments: { ...conditions, ...args } })
    try {
      await client.connect(transport)
      expect(
        await search({
          categoryId: null,
          noteQuery: " 昼食 ",
          cursor: { date: "2026-12-31", id: 43 },
        }),
      ).toMatchObject({
        structuredContent: {
          book: accessibleBooks[0],
          payments: [
            {
              id: 42,
              date: "2026-12-31",
              amount: 850,
              categoryId: null,
              categoryName: null,
              note: "昼食",
            },
          ],
          nextCursor: null,
        },
      })
      expect(searchRequests.at(-1)).toEqual({
        p_book_id: 11,
        p_start_date: "2026-12-01",
        p_end_date: "2026-12-31",
        p_category_id: null,
        p_uncategorized: true,
        p_note_query: "昼食",
        p_before_date: "2026-12-31",
        p_before_id: 43,
      })
      expect(await search({ noteQuery: "missing" })).toMatchObject({
        structuredContent: { payments: [], nextCursor: null },
      })
      expect(searchRequests.at(-1)).toMatchObject({ p_category_id: null, p_uncategorized: false })
      expect(await search({ categoryId: 101 })).toMatchObject({
        structuredContent: { payments: expect.any(Array) },
      })
      expect(searchRequests.at(-1)).toMatchObject({ p_category_id: 101, p_uncategorized: false })
      expect(await search({ categoryId: 999 })).toMatchObject({ isError: true })
      expect(await search({ bookId: 999 })).toMatchObject({ isError: true })
      const before = householdRequests
      for (const invalid of [
        { startDate: "2026-12-32" },
        { startDate: "2021-12-01" },
        { endDate: "2026-11-30" },
        { noteQuery: " " },
        { cursor: { date: "2026-11-30", id: 43 } },
      ])
        expect(await search(invalid)).toMatchObject({ isError: true })
      expect(householdRequests).toBe(before)
      householdFailure = true
      expect(await search({})).toMatchObject({ isError: true })
    } finally {
      householdFailure = false
      await client.close()
    }
  })

  it("登録権限のみの認可では参照ツールを公開せず、直接呼び出してもDBにアクセスしない", async () => {
    const { access_token: token } = await authorize("payments:create")
    const { client, transport } = connectClient(token, "auto")
    try {
      await client.connect(transport)
      expect((await client.listTools()).tools.map(({ name }) => name)).toEqual([
        "prepare_payment",
        "create_payment",
        "cancel_payment",
      ])
      const before = householdRequests
      const beforeDeletion = deletionRpcCalls.length
      await expect(
        client.callTool({
          name: "delete_payment",
          arguments: { bookId: 11, paymentId: 42, operationId: deletionOperation },
        }),
      ).rejects.toMatchObject({ code: -32602 })
      expect(deletionRpcCalls.length).toBe(beforeDeletion)
      await expect(client.callTool({ name: "list_books", arguments: {} })).rejects.toMatchObject({
        code: -32602,
      })
      await expect(
        client.callTool({ name: "list_categories", arguments: { bookId: 11 } }),
      ).rejects.toMatchObject({ code: -32602 })
      await expect(
        client.callTool({
          name: "get_monthly_summary",
          arguments: { bookId: 11, month: "2026-12" },
        }),
      ).rejects.toMatchObject({ code: -32602 })
      await expect(
        client.callTool({
          name: "get_category_summary",
          arguments: { bookId: 11, month: "2026-12" },
        }),
      ).rejects.toMatchObject({ code: -32602 })
      await expect(
        client.callTool({
          name: "search_payments",
          arguments: { bookId: 11, startDate: "2026-12-01", endDate: "2026-12-31" },
        }),
      ).rejects.toMatchObject({ code: -32602 })
      expect(householdRequests).toBe(before)
    } finally {
      await client.close()
    }
  })

  it("登録権限で確認内容を用意し、同じ操作ID・本人JWT・同じ入力を保存RPCに渡す", async () => {
    const { access_token: token } = await authorize("payments:create")
    const { client, transport } = connectClient(token, "auto")
    const payment = { bookId: 11, date: "2026-12-31", amount: 850, categoryId: null, note: "昼食" }
    const rpcArgs = {
      p_grant_id: lastGrantId,
      p_book_id: 11,
      p_date: payment.date,
      p_amount: 850,
      p_category_id: null,
      p_note: "昼食",
    }
    try {
      await client.connect(transport)
      const start = paymentRpcCalls.length
      expect(await client.callTool({ name: "prepare_payment", arguments: payment })).toMatchObject({
        structuredContent: {
          operationId: paymentOperation,
          bookName: "家計簿",
          categoryName: null,
          payment,
        },
      })
      expect(paymentRpcCalls.slice(start)).toEqual([{ name: "prepare_mcp_payment", args: rpcArgs }])
      const confirmation = { ...payment, operationId: paymentOperation }
      expect(
        await client.callTool({ name: "create_payment", arguments: confirmation }),
      ).toMatchObject({ structuredContent: { paymentId: 123 } })
      expect(paymentRpcCalls.at(-1)).toEqual({
        name: "confirm_mcp_payment",
        args: { ...rpcArgs, p_operation_id: paymentOperation },
      })
      expect(
        await client.callTool({
          name: "create_payment",
          arguments: { ...confirmation, amount: 851 },
        }),
      ).toMatchObject({ isError: true })
      expect(
        await client.callTool({
          name: "cancel_payment",
          arguments: { operationId: paymentOperation },
        }),
      ).toMatchObject({ structuredContent: { cancelled: true } })
      const before = paymentRpcCalls.length
      for (const invalid of [
        { ...payment, amount: -1 },
        { ...payment, date: "2033-01-01" },
        { ...payment, note: "a".repeat(31) },
      ]) {
        await expect(
          client.callTool({ name: "prepare_payment", arguments: invalid }),
        ).resolves.toMatchObject({ isError: true })
      }
      expect(paymentRpcCalls.length).toBe(before)
    } finally {
      await client.close()
    }
  })

  it("参照権限のみの認可で登録ツールを直接呼び出しても登録RPCに到達しない", async () => {
    const { access_token: token } = await authorize()
    const { client, transport } = connectClient(token, "auto")
    try {
      await client.connect(transport)
      const before = paymentRpcCalls.length
      await expect(
        client.callTool({
          name: "create_payment",
          arguments: { operationId: paymentOperation, bookId: 11, date: "2026-12-31", amount: 850 },
        }),
      ).rejects.toMatchObject({ code: -32602 })
      expect(paymentRpcCalls.length).toBe(before)
    } finally {
      await client.close()
    }
  })

  it("変更scopeの認可でのみ1件の変更を準備し、同じ対象とpatchを確定RPCへ渡す", async () => {
    const { access_token: token } = await authorize("payments:update")
    const { client, transport } = connectClient(token, "auto")
    const input = { bookId: 11, paymentId: 42, changes: { date: "2026-12-31" } }
    const args = {
      p_grant_id: lastGrantId,
      p_book_id: 11,
      p_payment_id: 42,
      p_changes: input.changes,
    }
    try {
      await client.connect(transport)
      expect((await client.listTools()).tools.map(({ name }) => name)).toEqual([
        "prepare_payment_update",
        "update_payment",
        "cancel_payment_update",
      ])
      expect(
        await client.callTool({ name: "prepare_payment_update", arguments: input }),
      ).toMatchObject({
        structuredContent: {
          operationId: paymentUpdateOperation,
          ...input,
          bookName: "家計簿",
          before: {
            date: "2027-01-01",
            amount: 850,
            categoryId: 101,
            categoryName: "食費",
            note: "Lunch",
          },
          after: {
            date: "2026-12-31",
            amount: 850,
            categoryId: 101,
            categoryName: "食費",
            note: "Lunch",
          },
        },
      })
      expect(paymentUpdateRpcCalls.at(-1)).toEqual({ name: "prepare_mcp_payment_update", args })
      const confirmation = { ...input, operationId: paymentUpdateOperation }
      expect(
        await client.callTool({ name: "update_payment", arguments: confirmation }),
      ).toMatchObject({ structuredContent: { paymentId: 42 } })
      expect(paymentUpdateRpcCalls.at(-1)).toEqual({
        name: "confirm_mcp_payment_update",
        args: { ...args, p_operation_id: paymentUpdateOperation },
      })
      expect(
        await client.callTool({
          name: "update_payment",
          arguments: { ...confirmation, changes: { date: "2026-12-30" } },
        }),
      ).toMatchObject({ isError: true })
      expect(
        await client.callTool({
          name: "cancel_payment_update",
          arguments: { operationId: paymentUpdateOperation },
        }),
      ).toMatchObject({ structuredContent: { cancelled: true } })
      const before = paymentUpdateRpcCalls.length
      for (const changes of [
        {},
        { amount: -1 },
        { amount: 0.5 },
        { amount: 100_000_000 },
        { categoryId: 0 },
        { date: "2033-01-01" },
        { date: "2026-02-30" },
        { note: "a".repeat(31) },
        { bookId: 12 },
      ])
        expect(
          await client.callTool({
            name: "prepare_payment_update",
            arguments: { ...input, changes },
          }),
        ).toMatchObject({ isError: true })
      expect(paymentUpdateRpcCalls.length).toBe(before)
      expect(
        await client.callTool({
          name: "prepare_payment_update",
          arguments: { ...input, changes: { note: "", categoryId: null, amount: 0 } },
        }),
      ).toMatchObject({
        structuredContent: { changes: { note: null, categoryId: null, amount: 0 } },
      })
    } finally {
      await client.close()
    }
  })

  it("既存の登録grantから変更ツールを直接呼び出してもRPCに到達しない", async () => {
    const { access_token: token } = await authorize("payments:create")
    const { client, transport } = connectClient(token, "auto")
    try {
      await client.connect(transport)
      const before = paymentUpdateRpcCalls.length
      await expect(
        client.callTool({
          name: "prepare_payment_update",
          arguments: { bookId: 11, paymentId: 42, changes: { amount: 1 } },
        }),
      ).rejects.toMatchObject({ code: -32602 })
      expect(paymentUpdateRpcCalls.length).toBe(before)
    } finally {
      await client.close()
    }
  })

  it("削除権限で特定の支払いだけを確認用に取得し、同じ操作IDで削除・取消を要求する", async () => {
    const grant = await authorize("payments:delete")
    const { client, transport } = connectClient(grant.access_token, "auto")
    const target = { bookId: 11, paymentId: 42 }
    const args = { p_grant_id: lastGrantId, p_book_id: 11, p_payment_id: 42 }
    try {
      await client.connect(transport)
      const tools = (await client.listTools()).tools
      expect(tools.map(({ name }) => name)).toEqual([
        "prepare_payment_deletion",
        "delete_payment",
        "cancel_payment_deletion",
      ])
      expect(tools.find(({ name }) => name === "delete_payment")?.annotations).toMatchObject({
        destructiveHint: true,
        idempotentHint: true,
        readOnlyHint: false,
      })
      const start = deletionRpcCalls.length
      expect(
        await client.callTool({ name: "prepare_payment_deletion", arguments: target }),
      ).toMatchObject({
        structuredContent: {
          operationId: deletionOperation,
          bookId: 11,
          bookName: "家計簿",
          payment: {
            id: 42,
            date: "2026-12-31",
            amount: 850,
            note: "昼食",
            categoryId: null,
            categoryName: null,
          },
        },
      })
      expect(deletionRpcCalls.slice(start)).toEqual([
        { name: "prepare_mcp_payment_deletion", args },
      ])
      const confirmation = { ...target, operationId: deletionOperation }
      for (const _ of [1, 2]) {
        expect(
          await client.callTool({ name: "delete_payment", arguments: confirmation }),
        ).toMatchObject({
          structuredContent: { paymentId: 42 },
        })
        expect(deletionRpcCalls.at(-1)).toEqual({
          name: "confirm_mcp_payment_deletion",
          args: { ...args, p_operation_id: deletionOperation },
        })
      }
      expect(
        await client.callTool({
          name: "delete_payment",
          arguments: { ...confirmation, paymentId: 43 },
        }),
      ).toMatchObject({ isError: true })
      expect(
        await client.callTool({
          name: "cancel_payment_deletion",
          arguments: { operationId: deletionOperation },
        }),
      ).toMatchObject({ structuredContent: { cancelled: true } })
      const callsBefore = deletionRpcCalls.length
      expect(
        await client.callTool({
          name: "prepare_payment_deletion",
          arguments: { ...target, paymentId: 0 },
        }),
      ).toMatchObject({ isError: true })
      expect(deletionRpcCalls.length).toBe(callsBefore)
      connections.delete(lastGrantId)
      expect(
        (await dispatch(endpoint, { headers: { Authorization: `Bearer ${grant.access_token}` } }))
          .status,
      ).toBe(401)
    } finally {
      await client.close()
    }
  })

  it("4つの権限を明示的に選んだ連携は全操作を公開する", async () => {
    const { access_token: token } = await authorize(
      "household:read payments:create payments:update payments:delete",
    )
    const { client, transport } = connectClient(token, "auto")
    try {
      await client.connect(transport)
      expect((await client.listTools()).tools.map(({ name }) => name)).toEqual(
        expect.arrayContaining([
          "search_payments",
          "create_payment",
          "update_payment",
          "delete_payment",
        ]),
      )
    } finally {
      await client.close()
    }
  })

  it("更新トークンで許可範囲を拡大できない", async () => {
    const grant = await authorize()
    const expand = await form("/oauth/token", {
      grant_type: "refresh_token",
      client_id: grant.clientId,
      refresh_token: grant.refresh_token,
      scope: "household:read payments:create payments:update payments:delete",
      resource: endpoint.href,
    })
    expect(expand.status).toBe(200)
    expect(await expand.json()).toMatchObject({ scope: "household:read" })
  })

  it("同じKVでも別originへ認可コード・access・refresh tokenを移用できない", async () => {
    const other = new URL("http://127.0.0.1:8787")
    const otherEndpoint = new URL("/mcp", other)
    const otherToken = new URL("/oauth/token", other)
    const authorization = await authorizationCode()
    const exchangeBody = {
      grant_type: "authorization_code",
      client_id: authorization.clientId,
      code: authorization.code,
      code_verifier: verifier,
      redirect_uri: redirectUri,
    }
    expect((await form(otherToken, exchangeBody)).status).toBe(400)
    expect((await form(otherToken, { ...exchangeBody, resource: otherEndpoint.href })).status).toBe(
      400,
    )
    const tokens = await exchange(authorization)
    expect(tokens.status).toBe(200)
    const grant = (await tokens.json()) as { access_token: string; refresh_token: string }
    expect(
      (
        await dispatch(otherEndpoint, {
          headers: { Authorization: `Bearer ${grant.access_token}` },
        })
      ).status,
    ).toBe(401)
    const refreshBody = {
      grant_type: "refresh_token",
      client_id: authorization.clientId,
      refresh_token: grant.refresh_token,
    }
    expect((await form(otherToken, refreshBody)).status).toBe(400)
    expect((await form(otherToken, { ...refreshBody, resource: otherEndpoint.href })).status).toBe(
      400,
    )
    const originalRefresh = await form("/oauth/token", {
      grant_type: "refresh_token",
      client_id: authorization.clientId,
      refresh_token: grant.refresh_token,
      resource: endpoint.href,
    })
    expect(originalRefresh.status).toBe(200)
  })

  it("失効間近の本人セッションから新しいMCPトークンを発行しない", async () => {
    accessLifetime = 1
    try {
      const response = await exchange(await authorizationCode())
      expect(response.status).toBe(400)
      expect(await response.json()).toMatchObject({ error: "invalid_grant" })
    } finally {
      accessLifetime = 3600
    }
  })

  it("DBで解除した連携はKVにtokenが残っていても新規接続と更新を拒否する", async () => {
    const grant = await authorize()
    const revoked = lastGrantId
    const other = await authorize()
    connections.delete(revoked)
    expect(
      (await dispatch(endpoint, { headers: { Authorization: `Bearer ${grant.access_token}` } }))
        .status,
    ).toBe(401)
    const refreshed = await form("/oauth/token", {
      grant_type: "refresh_token",
      client_id: grant.clientId,
      refresh_token: grant.refresh_token,
      resource: endpoint.href,
    })
    expect(refreshed.status).toBe(400)
    expect(await refreshed.json()).toMatchObject({ error: "invalid_grant" })
    const { client, transport } = connectClient(other.access_token, "auto")
    try {
      await client.connect(transport)
      expect(client.getServerVersion()?.name).toBe("burneto")
    } finally {
      await client.close()
    }
  })

  it.each([
    ["MCP_PREVIEW_ORIGIN", "https://pr-2402-burneto-mcp-dev.coursek8814.workers.dev"],
    ["MCP_PUBLIC_ORIGIN", "https://mcp.burneto.com"],
  ])(
    "%s は指定originでOAuthを発見でき、他originを拒否して過剰アクセスを制限する",
    async (binding, previewOrigin) => {
      const hosted = new Miniflare({
        workers: [
          {
            config: {
              name: "preview-origin-transport",
              compatibilityDate: "2026-12-30",
              manifest: {
                mainModule: "proxy.js",
                modules: {
                  "proxy.js": {
                    type: "esm",
                    // Miniflareの入口では物理Hostに書き換わるため、Worker間fetchで公開originを再現する。
                    contents: `export default { fetch(request, env) {
                    const target = new URL(new URL(request.url).searchParams.get("target"))
                    return env.TARGET.fetch(new Request(target, { headers: { host: target.host } }))
                  } }`,
                  },
                },
              },
              env: { TARGET: { type: "worker", worker: "burneto-mcp-preview-test" } },
            },
          },
          {
            config: {
              name: "burneto-mcp-preview-test",
              compatibilityDate: "2026-12-30",
              compatibilityFlags: ["nodejs_compat"],
              manifest: {
                mainModule: "index.js",
                modules: {
                  "index.js": {
                    type: "esm",
                    contents: readFileSync(
                      ".cloudflare/output/v1/workers/default/bundle/index.js",
                      "utf8",
                    ),
                  },
                },
              },
              env: {
                OAUTH_KV: { type: "kv" },
                MCP_EDGE_LIMIT: {
                  type: "rate-limit",
                  namespace: "23970101",
                  simple: { limit: 2, period: 60 },
                },
                MCP_USER_LIMIT: {
                  type: "rate-limit",
                  namespace: "23970102",
                  simple: { limit: 120, period: 60 },
                },
                [binding]: { type: "text", value: previewOrigin },
                SUPABASE_URL: { type: "text", value: "https://auth.example.test" },
                SUPABASE_PUBLISHABLE_KEY: { type: "text", value: "test-key" },
              },
            },
          },
        ],
      })
      try {
        await hosted.ready
        const hostedFetch = async (path: string) => {
          const url = new URL(path, previewOrigin)
          return hosted.dispatchFetch(`http://localhost/?target=${encodeURIComponent(url.href)}`)
        }
        const metadata = await hostedFetch("/.well-known/oauth-protected-resource/mcp")
        expect(metadata.status, await metadata.clone().text()).toBe(200)
        expect(await metadata.json()).toMatchObject({
          resource: `${previewOrigin}/mcp`,
          authorization_servers: [previewOrigin],
        })
        expect((await hostedFetch("/mcp")).status).toBe(401)
        expect(
          (await hostedFetch("https://pr-2403-burneto-mcp-dev.coursek8814.workers.dev/mcp")).status,
        ).toBe(403)
        expect((await hostedFetch(previewOrigin.replace("https:", "http:") + "/mcp")).status).toBe(
          403,
        )
        const limited = await hostedFetch("/mcp")
        expect(limited.status).toBe(429)
        expect(limited.headers.get("Retry-After")).toBe("60")
      } finally {
        await hosted.dispose()
      }
    },
  )

  it("認証済み利用者の過剰アクセスを本人認可とDB照会より前に制限する", async () => {
    const { access_token: token } = await authorize()
    let blocked = false
    for (let i = 0; i < 121; i++) {
      const before = accountRequests
      const response = await dispatch(endpoint, { headers: { Authorization: `Bearer ${token}` } })
      if (response.status === 429) {
        expect(response.headers.get("Retry-After")).toBe("60")
        expect(accountRequests).toBe(before)
        blocked = true
        break
      }
      expect(accountRequests).toBe(before + 1)
      await response.body?.cancel()
    }
    expect(blocked).toBe(true)
  }, 30000)

  it("不正なOrigin・Hostを拒否する", async () => {
    expect(
      (await dispatch(endpoint, { headers: { Origin: "https://untrusted.example" } })).status,
    ).toBe(403)
    const rejected = await dispatch("/authorize", { method: "POST", headers: { Origin: "null" } })
    expect(rejected.status).toBe(403)
    expect((await dispatch("http://untrusted.example/mcp")).status).toBe(403)
  })
})

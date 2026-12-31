import assert from "node:assert/strict"
import { test } from "node:test"

import { cleanupPreview } from "./cleanup.mjs"
import { deploymentArgs } from "./deploy.mjs"
import { mcpPreviewOrigin, validateMcpPreviewBuild } from "./mcp.mjs"
import { deploymentReport } from "./report.mjs"

const env = {
  PR_NUMBER: "2402",
  PREVIEW_APP: "mcp",
  PREVIEW_BRANCH: "issue-2391/mcp-client-management",
  DEPLOYED_SHA: "a".repeat(40),
  GITHUB_REPOSITORY: "kosnu/savings",
  GITHUB_RUN_ID: "1",
  GITHUB_RUN_NUMBER: "1",
  GITHUB_RUN_ATTEMPT: "1",
  MCP_OAUTH_KV_ID: "a".repeat(32),
  MCP_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_fixture",
  CLOUDFLARE_ACCOUNT_ID: "b".repeat(32),
  CLOUDFLARE_API_TOKEN: "fixture",
}
const config = { buildContext: { mode: "development", isPreview: true } }
const worker = {
  name: "burneto-mcp-dev",
  workersDev: true,
  domains: [],
  env: {
    OAUTH_KV: { type: "kv", id: env.MCP_OAUTH_KV_ID },
    MCP_PREVIEW_ORIGIN: { type: "text", value: mcpPreviewOrigin(env.PR_NUMBER) },
    SUPABASE_URL: { type: "text", value: "https://ufekmuxkmodwydxmdbln.supabase.co" },
    SUPABASE_PUBLISHABLE_KEY: { type: "text", value: env.MCP_SUPABASE_PUBLISHABLE_KEY },
  },
}
test("検証対象PRのorigin、既存Dev KV、Dev Supabaseを持つnative Previewのみ配信する", () => {
  validateMcpPreviewBuild(config, worker, env)
  for (const patch of [
    { name: "burneto" },
    { domains: ["burneto.com"] },
    { env: { ...worker.env, OAUTH_KV: { type: "kv" } } },
    {
      env: { ...worker.env, MCP_PREVIEW_ORIGIN: { type: "text", value: mcpPreviewOrigin("2403") } },
    },
    { env: { ...worker.env, SUPABASE_URL: { type: "text", value: "https://prod.supabase.co" } } },
  ])
    assert.throws(() => validateMcpPreviewBuild(config, { ...worker, ...patch }, env))
  assert.throws(() => validateMcpPreviewBuild({ buildContext: { isPreview: false } }, worker, env))
  assert.throws(() => validateMcpPreviewBuild(config, worker, { ...env, MCP_OAUTH_KV_ID: "" }))
  assert.deepEqual(
    deploymentArgs("cf previews deploy [directory]\n --preview-name Preview\n", "pr-2402", "mcp"),
    [
      "--filter",
      "mcp",
      "exec",
      "cf",
      "previews",
      "deploy",
      "--preview-name",
      "pr-2402",
      "--prebuilt",
      "--mode",
      "development",
    ],
  )
  const deployment = {
    type: "preview",
    deployment_id: "fixture",
    preview_name: "pr-2402",
    preview_urls: [mcpPreviewOrigin("2402")],
  }
  assert.equal(deploymentReport(deployment, env).url, `${mcpPreviewOrigin("2402")}/mcp`)
  assert.throws(() =>
    deploymentReport({ ...deployment, preview_urls: [mcpPreviewOrigin("2403")] }, env),
  )
})

test("rate limitを追加する構成はDevのnamespace・上限・ログ設定だけを許可する", () => {
  const edge = { type: "rate-limit", namespace: "23970101", simple: { limit: 300, period: 60 } }
  const user = { type: "rate-limit", namespace: "23970102", simple: { limit: 120, period: 60 } }
  const secured = {
    ...worker,
    env: { ...worker.env, MCP_EDGE_LIMIT: edge, MCP_USER_LIMIT: user },
    observability: {
      enabled: true,
      redactQueryString: true,
      logs: { enabled: true, invocationLogs: false },
      traces: { enabled: false },
    },
  }
  validateMcpPreviewBuild(config, secured, env)
  for (const patch of [
    { env: { ...secured.env, MCP_EDGE_LIMIT: { ...edge, namespace: "23970201" } } },
    { env: { ...secured.env, MCP_USER_LIMIT: { ...user, simple: { limit: 1000, period: 60 } } } },
    { env: { ...secured.env, MCP_USER_LIMIT: { ...user, scope: "global" } } },
    { env: { ...worker.env, MCP_EDGE_LIMIT: edge } },
    { env: { ...secured.env, EXTRA: { type: "secret" } } },
    { observability: { ...secured.observability, redactQueryString: false } },
    { observability: { ...secured.observability, traces: { enabled: true } } },
    { observability: { ...secured.observability, logs: { enabled: true, invocationLogs: true } } },
  ])
    assert.throws(() => validateMcpPreviewBuild(config, { ...secured, ...patch }, env))
})

test("MCP Preview終了時はPR固有のnative Previewだけ削除しKVやWebには触らない", async () => {
  const pr = {
    number: 2402,
    state: "closed",
    head: {
      ref: env.PREVIEW_BRANCH,
      sha: env.DEPLOYED_SHA,
      repo: { full_name: env.GITHUB_REPOSITORY },
    },
    base: { ref: "main" },
  }
  let exists = true
  const deletes = []
  const get = async (path) => {
    assert.equal(path, "/repos/kosnu/savings/pulls/2402")
    return pr
  }
  await cleanupPreview(env, get, async (value, request) => {
    const url = new URL(value)
    assert.ok(url.pathname.includes("/workers/workers/burneto-mcp-dev/previews"))
    if (request.method === "DELETE") {
      deletes.push(url.pathname)
      exists = false
    }
    return Response.json({
      success: true,
      errors: [],
      result: exists ? [{ name: "pr-2402" }, { name: "pr-2403" }] : [{ name: "pr-2403" }],
    })
  })
  assert.deepEqual(deletes, [
    `/client/v4/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/workers/workers/burneto-mcp-dev/previews/pr-2402`,
  ])
})

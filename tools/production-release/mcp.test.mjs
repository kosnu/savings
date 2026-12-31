import assert from "node:assert/strict"
import { test } from "node:test"

import { validateMcpProductionBuild } from "./mcp.mjs"

const env = {
  MCP_OAUTH_KV_ID: "a".repeat(32),
  MCP_SUPABASE_URL: "https://izuzqvgvgquqqimwuygw.supabase.co",
  MCP_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_build_fixture",
}
const config = { buildContext: { mode: "production", isPreview: false } }
const worker = {
  name: "burneto-mcp",
  workersDev: false,
  domains: ["mcp.burneto.com"],
  env: {
    OAUTH_KV: { type: "kv", id: env.MCP_OAUTH_KV_ID },
    MCP_PUBLIC_ORIGIN: { type: "text", value: "https://mcp.burneto.com" },
    SUPABASE_URL: { type: "text", value: env.MCP_SUPABASE_URL },
    SUPABASE_PUBLISHABLE_KEY: { type: "text", value: env.MCP_SUPABASE_PUBLISHABLE_KEY },
    MCP_EDGE_LIMIT: {
      type: "rate-limit",
      namespace: "23970201",
      simple: { limit: 300, period: 60 },
    },
    MCP_USER_LIMIT: {
      type: "rate-limit",
      namespace: "23970202",
      simple: { limit: 120, period: 60 },
    },
  },
  observability: {
    enabled: true,
    redactQueryString: true,
    logs: { enabled: true, invocationLogs: false },
    traces: { enabled: false },
  },
}
test("本番MCP Workerと公開可能キー・本番namespace・privacyログだけを許可する", () => {
  validateMcpProductionBuild(config, worker, env)
  for (const patch of [
    { name: "burneto" },
    { name: "burneto-mcp-dev" },
    { workersDev: true },
    { domains: ["burneto.com"] },
    { domains: ["mcp.burneto.com", "burneto.com"] },
    {
      env: {
        ...worker.env,
        SUPABASE_URL: { type: "text", value: "https://ufekmuxkmodwydxmdbln.supabase.co" },
      },
    },
    { env: { ...worker.env, OAUTH_KV: { type: "kv", id: "b".repeat(32) } } },
    {
      env: {
        ...worker.env,
        MCP_USER_LIMIT: { ...worker.env.MCP_USER_LIMIT, namespace: "23970102" },
      },
    },
    { env: { ...worker.env, EXTRA: { type: "secret" } } },
    { observability: { ...worker.observability, redactQueryString: false } },
    { observability: { ...worker.observability, traces: { enabled: true } } },
    { observability: { ...worker.observability, logs: { enabled: true, invocationLogs: true } } },
  ])
    assert.throws(() => validateMcpProductionBuild(config, { ...worker, ...patch }, env))
  assert.throws(() =>
    validateMcpProductionBuild(
      { buildContext: { mode: "production", isPreview: true } },
      worker,
      env,
    ),
  )
  assert.throws(() =>
    validateMcpProductionBuild(config, worker, {
      ...env,
      MCP_SUPABASE_PUBLISHABLE_KEY: "sb_secret_fixture",
    }),
  )
  assert.throws(() => validateMcpProductionBuild(config, worker, { ...env, MCP_OAUTH_KV_ID: "" }))
})

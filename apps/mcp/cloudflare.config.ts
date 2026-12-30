import { bindings, defineConfig } from "cf/config"

export default defineConfig({
  worker: {
    name: "burneto-mcp-dev",
    entrypoint: "src/worker.ts",
    compatibilityDate: "2026-12-30",
    compatibilityFlags: ["nodejs_compat"],
    workersDev: true,
    domains: [],
    env: {
      OAUTH_KV: bindings.kv(),
      SUPABASE_URL: bindings.text(process.env.MCP_SUPABASE_URL ?? "http://127.0.0.1:54321"),
      SUPABASE_PUBLISHABLE_KEY: bindings.text(process.env.MCP_SUPABASE_PUBLISHABLE_KEY ?? ""),
    },
    observability: {
      enabled: true,
      traces: { enabled: true },
    },
  },
})

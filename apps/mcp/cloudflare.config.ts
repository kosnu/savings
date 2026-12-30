import { bindings, defineConfig } from "cf/config"

export default defineConfig(({ isPreview }) => {
  const kvId = process.env.MCP_OAUTH_KV_ID
  const publicOrigin = process.env.MCP_PREVIEW_ORIGIN
  if (
    isPreview &&
    (!/^[a-f0-9]{32}$/u.test(kvId ?? "") ||
      !/^https:\/\/pr-[1-9][0-9]*-burneto-mcp-dev\.coursek8814\.workers\.dev$/u.test(
        publicOrigin ?? "",
      ))
  ) {
    throw new Error("Dev MCP Preview のKV IDと正確なoriginが必要です。")
  }
  return {
    worker: {
      name: "burneto-mcp-dev",
      entrypoint: "src/worker.ts",
      compatibilityDate: "2026-12-30",
      compatibilityFlags: ["nodejs_compat"],
      workersDev: true,
      domains: [],
      env: {
        OAUTH_KV: bindings.kv(isPreview ? { id: kvId } : {}),
        MCP_PREVIEW_ORIGIN: bindings.text(isPreview ? (publicOrigin ?? "") : ""),
        SUPABASE_URL: bindings.text(process.env.MCP_SUPABASE_URL ?? "http://127.0.0.1:54321"),
        SUPABASE_PUBLISHABLE_KEY: bindings.text(process.env.MCP_SUPABASE_PUBLISHABLE_KEY ?? ""),
      },
      observability: {
        enabled: true,
        traces: { enabled: true },
      },
    },
  }
})

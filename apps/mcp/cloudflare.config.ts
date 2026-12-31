import { bindings, defineConfig } from "cf/config"

const productionOrigin = "https://mcp.burneto.com"
const productionSupabase = "https://izuzqvgvgquqqimwuygw.supabase.co"
export default defineConfig(({ mode, isPreview }) => {
  const production = !isPreview && mode === "production"
  const kvId = process.env.MCP_OAUTH_KV_ID
  const previewOrigin = process.env.MCP_PREVIEW_ORIGIN
  const supabaseUrl = process.env.MCP_SUPABASE_URL
  const key = process.env.MCP_SUPABASE_PUBLISHABLE_KEY
  if (
    isPreview &&
    (!/^[a-f0-9]{32}$/u.test(kvId ?? "") ||
      !/^https:\/\/pr-[1-9][0-9]*-burneto-mcp-dev\.coursek8814\.workers\.dev$/u.test(
        previewOrigin ?? "",
      ))
  ) {
    throw new Error("Dev MCP Preview のKV IDと正確なoriginが必要です。")
  }
  if (
    production &&
    (!/^[a-f0-9]{32}$/u.test(kvId ?? "") ||
      supabaseUrl !== productionSupabase ||
      !/^sb_publishable_[A-Za-z0-9_-]+$/u.test(key ?? ""))
  ) {
    throw new Error("本番MCP専用KV・Supabase URL・公開可能キーが必要です。")
  }
  return {
    worker: {
      name: production ? "burneto-mcp" : "burneto-mcp-dev",
      entrypoint: "src/worker.ts",
      compatibilityDate: "2026-12-30",
      compatibilityFlags: ["nodejs_compat"],
      workersDev: !production,
      domains: production ? [new URL(productionOrigin).hostname] : [],
      env: {
        OAUTH_KV: bindings.kv(isPreview || production ? { id: kvId } : {}),
        ...(production
          ? { MCP_PUBLIC_ORIGIN: bindings.text(productionOrigin) }
          : { MCP_PREVIEW_ORIGIN: bindings.text(isPreview ? (previewOrigin ?? "") : "") }),
        SUPABASE_URL: bindings.text(supabaseUrl ?? "http://127.0.0.1:54321"),
        SUPABASE_PUBLISHABLE_KEY: bindings.text(key ?? ""),
        MCP_EDGE_LIMIT: bindings.rateLimit({
          namespace: production ? "23970201" : "23970101",
          simple: { limit: 300, period: 60 },
        }),
        MCP_USER_LIMIT: bindings.rateLimit({
          namespace: production ? "23970202" : "23970102",
          simple: { limit: 120, period: 60 },
        }),
      },
      // OAuth callback URLや認可ヘッダー・外部リクエストを観測データに含めない。
      observability: {
        enabled: true,
        redactQueryString: true,
        logs: { enabled: true, invocationLogs: false },
        traces: { enabled: false },
      },
    },
  }
})

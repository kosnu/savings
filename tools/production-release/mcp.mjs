import { readFileSync, readdirSync } from "node:fs"
import { pathToFileURL } from "node:url"

const productionOrigin = "https://mcp.burneto.com"
const productionSupabase = "https://izuzqvgvgquqqimwuygw.supabase.co"

export function validateMcpProductionEnv(env) {
  if (
    !/^[a-f0-9]{32}$/u.test(env.MCP_OAUTH_KV_ID ?? "") ||
    !/^sb_publishable_[A-Za-z0-9_-]+$/u.test(env.MCP_SUPABASE_PUBLISHABLE_KEY ?? "") ||
    env.MCP_SUPABASE_URL !== productionSupabase
  )
    throw new Error("本番MCP専用KV・Supabase URL・公開可能キーが必要です。")
}
export function validateMcpProductionBuild(root, worker, env) {
  validateMcpProductionEnv(env)
  const kvId = env.MCP_OAUTH_KV_ID
  const key = env.MCP_SUPABASE_PUBLISHABLE_KEY
  const bindings = worker.env ?? {}
  const rateLimit = (binding, namespace, limit) =>
    binding?.type === "rate-limit" &&
    binding.namespace === namespace &&
    binding.simple?.limit === limit &&
    binding.simple.period === 60 &&
    Object.keys(binding).length === 3 &&
    Object.keys(binding.simple).length === 2
  const allowed = [
    "name",
    "compatibilityDate",
    "compatibilityFlags",
    "domains",
    "observability",
    "workersDev",
    "env",
    "manifest",
  ]
  if (
    root.buildContext?.mode !== "production" ||
    root.buildContext?.isPreview !== false ||
    root.accountId ||
    root.settings?.accountId ||
    worker.name !== "burneto-mcp" ||
    worker.workersDev !== false ||
    !Array.isArray(worker.domains) ||
    worker.domains.length !== 1 ||
    worker.domains[0] !== new URL(productionOrigin).hostname ||
    Object.keys(worker).some((name) => !allowed.includes(name)) ||
    Object.keys(bindings).length !== 6 ||
    bindings.OAUTH_KV?.type !== "kv" ||
    bindings.OAUTH_KV.id !== kvId ||
    bindings.MCP_PUBLIC_ORIGIN?.type !== "text" ||
    bindings.MCP_PUBLIC_ORIGIN.value !== productionOrigin ||
    bindings.SUPABASE_URL?.type !== "text" ||
    bindings.SUPABASE_URL.value !== productionSupabase ||
    bindings.SUPABASE_PUBLISHABLE_KEY?.type !== "text" ||
    bindings.SUPABASE_PUBLISHABLE_KEY.value !== key ||
    !rateLimit(bindings.MCP_EDGE_LIMIT, "23970201", 300) ||
    !rateLimit(bindings.MCP_USER_LIMIT, "23970202", 120) ||
    worker.observability?.enabled !== true ||
    worker.observability?.redactQueryString !== true ||
    worker.observability?.logs?.enabled !== true ||
    worker.observability?.logs?.invocationLogs !== false ||
    worker.observability?.traces?.enabled !== false
  ) {
    throw new Error("本番MCPのBuild Output・接続先・binding・ログ設定が不一致です。")
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] === "check-env") {
    validateMcpProductionEnv(process.env)
    process.exit(0)
  }
  if (process.argv[2] !== "check-build") throw new Error("Usage: mcp.mjs check-env | check-build")
  const output = new URL("apps/mcp/.cloudflare/output/", pathToFileURL(`${process.cwd()}/`))
  const versions = readdirSync(output).filter((entry) => /^v\d+$/u.test(entry))
  if (versions.length !== 1 || versions[0] !== "v1")
    throw new Error("単一の Build Output v1 が必要です。")
  const root = new URL("v1/", output)
  const read = (path) => JSON.parse(readFileSync(new URL(path, root), "utf8"))
  validateMcpProductionBuild(
    read("config.json"),
    read("workers/default/worker.config.json"),
    process.env,
  )
}

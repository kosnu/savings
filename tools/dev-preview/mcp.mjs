import { readFileSync, readdirSync } from "node:fs"
import { pathToFileURL } from "node:url"

import { prPreviewName } from "./preview.mjs"

export function mcpPreviewOrigin(number) {
  return `https://${prPreviewName(number)}-burneto-mcp-dev.coursek8814.workers.dev`
}

export function validateMcpPreviewBuild(root, worker, env) {
  const expectedOrigin = mcpPreviewOrigin(env.PR_NUMBER)
  const kvId = env.MCP_OAUTH_KV_ID
  const publishableKey = env.MCP_SUPABASE_PUBLISHABLE_KEY
  const devUrl = "https://ufekmuxkmodwydxmdbln.supabase.co"
  if (
    root.buildContext?.mode !== "development" ||
    root.buildContext?.isPreview !== true ||
    root.accountId ||
    root.settings?.accountId ||
    !/^[a-f0-9]{32}$/u.test(kvId ?? "") ||
    !/^sb_publishable_[A-Za-z0-9_-]+$/u.test(publishableKey ?? "")
  ) {
    throw new Error("Dev MCP PreviewのBuild OutputとDev専用bindingが必要です。")
  }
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
  const bindingCount = Object.keys(worker.env ?? {}).length
  const rateLimit = (binding, namespace, limit) =>
    binding?.type === "rate-limit" &&
    binding.namespace === namespace &&
    binding.simple?.limit === limit &&
    binding.simple.period === 60 &&
    Object.keys(binding).length === 3 &&
    Object.keys(binding.simple).length === 2
  // 既存PRの4 binding構成と、新しいDev専用rate limit構成を区別する。
  const validBindings =
    bindingCount === 4 ||
    (bindingCount === 6 &&
      rateLimit(worker.env?.MCP_EDGE_LIMIT, "23970101", 300) &&
      rateLimit(worker.env?.MCP_USER_LIMIT, "23970102", 120) &&
      worker.observability?.enabled === true &&
      worker.observability?.redactQueryString === true &&
      worker.observability?.logs?.enabled === true &&
      worker.observability?.logs?.invocationLogs === false &&
      worker.observability?.traces?.enabled === false)
  if (
    worker.name !== "burneto-mcp-dev" ||
    worker.workersDev !== true ||
    !Array.isArray(worker.domains) ||
    worker.domains.length !== 0 ||
    Object.keys(worker).some((key) => !allowed.includes(key)) ||
    !validBindings ||
    worker.env?.OAUTH_KV?.type !== "kv" ||
    worker.env.OAUTH_KV.id !== kvId ||
    worker.env?.MCP_PREVIEW_ORIGIN?.type !== "text" ||
    worker.env.MCP_PREVIEW_ORIGIN.value !== expectedOrigin ||
    worker.env?.SUPABASE_URL?.type !== "text" ||
    worker.env.SUPABASE_URL.value !== devUrl ||
    worker.env?.SUPABASE_PUBLISHABLE_KEY?.type !== "text" ||
    worker.env.SUPABASE_PUBLISHABLE_KEY.value !== publishableKey
  ) {
    throw new Error("MCP PreviewのWorker・origin・Dev接続先・KVが不一致です。")
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] === "origin") {
    console.log(mcpPreviewOrigin(process.argv[3]))
  } else if (process.argv[2] === "check-build") {
    const output = new URL("apps/mcp/.cloudflare/output/", pathToFileURL(`${process.cwd()}/`))
    const versions = readdirSync(output).filter((entry) => /^v\d+$/u.test(entry))
    if (versions.length !== 1 || versions[0] !== "v1")
      throw new Error("単一の Build Output v1 が必要です。")
    const root = new URL("v1/", output)
    const read = (path) => JSON.parse(readFileSync(new URL(path, root), "utf8"))
    validateMcpPreviewBuild(
      read("config.json"),
      read("workers/default/worker.config.json"),
      process.env,
    )
  } else {
    throw new Error("Usage: mcp.mjs origin <pr-number> | check-build")
  }
}

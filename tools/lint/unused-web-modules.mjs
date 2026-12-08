import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { basename, dirname, extname, join, relative, resolve, sep } from "node:path"
import { fileURLToPath } from "node:url"

const webRoot = "apps/web"
const srcRoot = join(webRoot, "src")
const importSpec = /(?:from\s+|import\(\s*|export\s+(?:\*|\{[^}]*\})\s+from\s+)['"]([^'"]+)['"]/g
const scriptExt = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"])
const skipDir = new Set([
  "node_modules",
  "dist",
  "coverage",
  "storybook-static",
  "__screenshots__",
  ".git",
])

function walk(dir, files = []) {
  if (!existsSync(dir)) return files
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry)
    if (skipDir.has(entry)) continue
    if (statSync(path).isDirectory()) {
      walk(path, files)
      continue
    }
    if (scriptExt.has(extname(path))) files.push(path)
  }
  return files
}

function normalizeRepoPath(root, path) {
  return relative(root, path).split(sep).join("/")
}

function hasSegment(path, name) {
  return path.split("/").includes(name)
}

function isTestOrStory(path) {
  return (
    /\.test\.[cm]?[jt]sx?$/.test(path) ||
    /\.stories\.[cm]?[jt]sx?$/.test(path) ||
    hasSegment(path, "test")
  )
}

function isDeclaration(path) {
  return path.endsWith(".d.ts")
}

function isComponentEntry(root, path) {
  if (basename(path) !== "index.ts") return false
  const dir = dirname(path)
  const name = basename(dir)
  return ["ts", "tsx"].some((ext) => existsSync(join(root, dir, `${name}.${ext}`)))
}

function isEntry(path) {
  return (
    path === "apps/web/src/main.tsx" ||
    path === "apps/web/seo.ts" ||
    path === "apps/web/.storybook/preview.tsx" ||
    path === "apps/web/.storybook/vitest.setup.ts" ||
    path === "apps/web/.storybook-test/vitest.setup.ts" ||
    path === "apps/web/vitest.setup.ts" ||
    path === "apps/web/vitest.msw.setup.ts" ||
    path === "apps/web/vitest.shared.setup.ts" ||
    path === "apps/web/src/test/globalSetup.ts" ||
    /\.stories\.[cm]?[jt]sx?$/.test(path)
  )
}

function resolveImport(root, importer, spec) {
  const [specifier] = spec.split(/[?#]/, 1)
  if (!specifier.startsWith(".") && !specifier.startsWith("/src/")) return undefined

  const base = specifier.startsWith("/src/")
    ? join(root, srcRoot, specifier.slice("/src/".length))
    : resolve(root, dirname(importer), specifier)
  const candidates = []
  const ext = extname(base)
  if (scriptExt.has(ext)) {
    candidates.push(base)
  } else {
    if (ext) candidates.push(`${base}.ts`, `${base}.tsx`)
    for (const next of scriptExt) candidates.push(`${base}${next}`)
    for (const next of [".ts", ".tsx", ".js", ".jsx", ".mjs"]) {
      candidates.push(join(base, `index${next}`))
    }
  }

  return candidates
    .map((candidate) => normalizeRepoPath(root, candidate))
    .find((candidate) => existsSync(join(root, candidate)))
}

function collectImporters(root, files) {
  const graph = new Map(files.map((path) => [path, []]))
  for (const path of files) {
    const source = readFileSync(join(root, path), "utf8")
    for (const match of source.matchAll(importSpec)) {
      const target = resolveImport(root, path, match[1])
      if (target && graph.has(target)) graph.get(path).push(target)
    }
  }
  return graph
}

function reachableFrom(graph, entries) {
  const seen = new Set()
  const queue = entries.filter((path) => graph.has(path))
  while (queue.length > 0) {
    const path = queue.pop()
    if (seen.has(path)) continue
    seen.add(path)
    for (const target of graph.get(path) ?? []) {
      if (!seen.has(target)) queue.push(target)
    }
  }
  return seen
}

export function findUnusedWebModules(root) {
  const files = walk(join(root, webRoot)).map((path) => normalizeRepoPath(root, path))
  const graph = collectImporters(root, files)
  const reachable = reachableFrom(
    graph,
    files.filter((path) => isEntry(path)),
  )

  return files.filter(
    (path) =>
      path.startsWith(`${srcRoot}/`) &&
      !isTestOrStory(path) &&
      !isDeclaration(path) &&
      !isComponentEntry(root, path) &&
      !reachable.has(path),
  )
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const unused = findUnusedWebModules(resolve("."))
  if (unused.length > 0) {
    console.error(
      "アプリまたはStoryから参照されていない本番モジュールです。使うか、テストだけの残留なら削除してください。",
    )
    for (const path of unused) console.error(path)
    process.exit(1)
  }
}

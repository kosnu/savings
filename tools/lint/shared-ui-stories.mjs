import { execFileSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import { basename, dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { parseArgs } from "node:util"

import { parseSync } from "vite-plus"

const sharedRoot = "apps/web/src/components"

function git(root, args) {
  return execFileSync("git", args, { cwd: root, encoding: "utf8" })
}

function publishesComponent(source, name) {
  const { program } = parseSync("index.ts", source)
  return program.body.some(
    (node) =>
      node.type === "ExportNamedDeclaration" &&
      node.exportKind === "value" &&
      [`./${name}`, `./${name}.tsx`].includes(node.source?.value) &&
      node.specifiers.some(
        (specifier) =>
          specifier.exportKind === "value" &&
          /^[A-Z][A-Za-z0-9]*[a-z][A-Za-z0-9]*$/.test(specifier.exported?.name ?? ""),
      ),
  )
}

export function findMissingStories(root, base) {
  const commit = git(root, ["rev-parse", "--verify", "--end-of-options", `${base}^{commit}`]).trim()
  const changed = git(root, [
    "diff",
    "--name-only",
    "-z",
    "--no-renames",
    "--diff-filter=AM",
    commit,
    "--",
    sharedRoot,
  ]).split("\0")
  const baseFiles = new Set(
    git(root, ["ls-tree", "-rz", "--name-only", commit, "--", sharedRoot]).split("\0"),
  )
  const untracked = git(root, [
    "ls-files",
    "--others",
    "--exclude-standard",
    "-z",
    "--",
    sharedRoot,
  ]).split("\0")
  const directories = new Set()
  for (const path of [...changed, ...untracked]) {
    const dir = dirname(path)
    if (basename(path) === "index.ts" || basename(path) === `${basename(dir)}.tsx`) {
      directories.add(dir)
    }
  }

  const missing = []
  for (const dir of directories) {
    const name = basename(dir)
    const entry = `${dir}/index.ts`
    const implementation = `${dir}/${name}.tsx`
    const story = `${dir}/${name}.stories.tsx`
    if (
      existsSync(join(root, story)) ||
      !existsSync(join(root, implementation)) ||
      !existsSync(join(root, entry))
    )
      continue
    if (!publishesComponent(readFileSync(join(root, entry), "utf8"), name)) continue
    if (
      baseFiles.has(implementation) &&
      baseFiles.has(entry) &&
      publishesComponent(git(root, ["show", `${commit}:${entry}`]), name)
    )
      continue
    missing.push(story)
  }
  return missing.sort()
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const {
    values: { base },
  } = parseArgs({ options: { base: { type: "string" } } })
  if (!base) throw new Error("比較元のcommitを --base で指定してください。")
  const missing = findMissingStories(fileURLToPath(new URL("../../", import.meta.url)), base)
  if (missing.length > 0) {
    console.error(
      `新規公開の共有UIに専用Storyがありません（Component Structure / Storyの作成条件）:\n${missing.join("\n")}`,
    )
    process.exitCode = 1
  }
}

import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

import { findMissingStories } from "./shared-ui-stories.mjs"

await test("新規公開の共有UIだけに専用Storyを求める", (t) => {
  const root = mkdtempSync(join(tmpdir(), "shared-ui-stories-"))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const git = (...args) => execFileSync("git", args, { cwd: root, stdio: "pipe" })
  const add = (name, entry, story = false, scope = "components/inputs") => {
    const dir = join(root, "apps/web/src", scope, name)
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, "index.ts"), entry)
    writeFileSync(join(dir, `${name}.tsx`), `export function ${name}() { return <input /> }\n`)
    if (story) writeFileSync(join(dir, `${name}.stories.tsx`), "export default {}\n")
  }

  git("init", "-q")
  add("Existing", 'export { Existing } from "./Existing"')
  add("PublicLater", 'export type { PublicLaterProps } from "./PublicLater"')
  git("add", ".")
  git("-c", "user.name=Story Test", "-c", "user.email=fixture@example.com", "commit", "-qm", "base")
  add("Existing", 'export { Existing as ExistingField } from "./Existing"')
  add("PublicLater", 'export { PublicLater, type PublicLaterProps } from "./PublicLater"')
  add("Select", 'export { Select, type SelectProps } from "./Select"')
  add("TextField", 'export { TextField } from "./TextField"', true)
  add("FieldTypes", 'export { type FieldTypes } from "./FieldTypes"')
  add("OnlyTypes", 'export type { OnlyTypes } from "./OnlyTypes"')
  add("Outside", 'export { Outside } from "./Outside"', false, "features/payments")
  const expected = [
    "apps/web/src/components/inputs/PublicLater/PublicLater.stories.tsx",
    "apps/web/src/components/inputs/Select/Select.stories.tsx",
  ]
  assert.deepEqual(findMissingStories(root, "HEAD"), expected)
  git("add", ".")
  assert.deepEqual(findMissingStories(root, "HEAD"), expected)
})

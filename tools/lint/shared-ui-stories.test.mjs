import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

import { findMissingStories } from "./shared-ui-stories.mjs"

await test("共有UIの新規公開時の欠落と公開中の専用Storyの削除を検出する", (t) => {
  const root = mkdtempSync(join(tmpdir(), "shared-ui-stories-"))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const git = (...args) => execFileSync("git", args, { cwd: root, stdio: "pipe" })
  const add = (name, entry, story = false, scope = "components/inputs") => {
    const dir = join(root, "apps/web/src", scope, name)
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, "index.ts"), entry)
    writeFileSync(join(dir, `${name}.tsx`), `export function ${name}() { return <input /> }\n`)
    if (story)
      writeFileSync(
        join(dir, `${name}.stories.tsx`),
        `import { ${name} } from "./${name}"\nexport default { component: ${name} }\nexport const Default = {}\n`,
      )
  }

  git("init", "-q")
  add("Existing", 'export { Existing } from "./Existing"')
  add("Retained", 'export { Retained } from "./Retained"', true)
  add("Removed", 'export { Removed } from "./Removed"', true)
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
  rmSync(join(root, "apps/web/src/components/inputs/Retained/Retained.stories.tsx"))
  rmSync(join(root, "apps/web/src/components/inputs/Removed"), { recursive: true })
  const missing = [
    "apps/web/src/components/inputs/PublicLater/PublicLater.stories.tsx",
    "apps/web/src/components/inputs/Retained/Retained.stories.tsx",
    "apps/web/src/components/inputs/Select/Select.stories.tsx",
  ]
  assert.deepEqual(findMissingStories(root, "HEAD"), missing)
  git("add", ".")
  assert.deepEqual(findMissingStories(root, "HEAD"), missing)
})

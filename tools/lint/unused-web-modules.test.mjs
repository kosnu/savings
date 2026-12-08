import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

import { findUnusedWebModules } from "./unused-web-modules.mjs"

await test("アプリやStoryから届かない本番モジュールと、テストだけが残したヘルパーを検出する", (t) => {
  const root = mkdtempSync(join(tmpdir(), "unused-web-modules-"))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const write = (path, source) => {
    mkdirSync(join(root, dirnameOf(path)), { recursive: true })
    writeFileSync(join(root, path), source)
  }
  write("apps/web/src/main.tsx", 'import { used } from "./utils/used"\nused()\n')
  write("apps/web/src/utils/used.ts", "export function used() {}\n")
  write(
    "apps/web/src/utils/formatter/formatDateToIsoString.ts",
    "export function formatDateToIsoString(date: Date) { return String(date) }\n",
  )
  write(
    "apps/web/src/utils/formatter/formatDateToIsoString.test.ts",
    'import { formatDateToIsoString } from "./formatDateToIsoString"\nformatDateToIsoString(new Date())\n',
  )
  write("apps/web/src/utils/useLoading.ts", "export function useLoading() { return false }\n")
  write(
    "apps/web/src/components/misc/Accordion/index.ts",
    'export { Accordion } from "./Accordion"\n',
  )
  write(
    "apps/web/src/components/misc/Accordion/Accordion.tsx",
    "export function Accordion() { return null }\n",
  )
  write(
    "apps/web/src/components/misc/Accordion/Accordion.stories.tsx",
    'import { Accordion } from "./Accordion"\nexport default { component: Accordion }\n',
  )
  write(
    "apps/web/src/features/payments/helpers/onlyFromStory.ts",
    "export function onlyFromStory() {}\n",
  )
  write(
    "apps/web/src/features/payments/listPayment/PaymentList/PaymentList.stories.tsx",
    'import { onlyFromStory } from "../../helpers/onlyFromStory"\nexport default {}\n',
  )
  write("apps/web/src/test/data/users.ts", "export const users = []\n")

  assert.deepEqual(findUnusedWebModules(root), [
    "apps/web/src/utils/formatter/formatDateToIsoString.ts",
    "apps/web/src/utils/useLoading.ts",
  ])
})

function dirnameOf(path) {
  return path.split("/").slice(0, -1).join("/")
}

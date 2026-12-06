import { basename, dirname } from "node:path/posix"

import { composeStories } from "@storybook/react-vite"
import { expect, test } from "vite-plus/test"

const stories = import.meta.glob<Parameters<typeof composeStories>[0]>(
  "../{app,components,features}/**/*.stories.tsx",
)
const implementations = import.meta.glob<Record<string, unknown>>([
  "../{app,components,features}/**/*.tsx",
  "!**/*.stories.tsx",
  "!**/*.test.tsx",
])

test("各 Story が同じディレクトリの部品を対象とし、少なくとも1つの例を公開する", async () => {
  expect(Object.keys(stories).length).toBeGreaterThan(0)
  for (const [file, load] of Object.entries(stories)) {
    const story = await load()
    const dir = dirname(file)
    const name = basename(dir)
    const path = `${dir}/${name}.tsx`
    expect(implementations[path], `${file} に対応する実装 ${path} が必要です`).toBeDefined()
    const implementation = await implementations[path]()
    // 複数の部品をまとめるモジュールと Dialog.Root のような複合部品も扱う。
    const exports = name in implementation ? [implementation[name]] : Object.values(implementation)
    const targets = exports.map((value) =>
      typeof value === "object" && value !== null && "Root" in value ? value.Root : value,
    )
    const component = story.default?.component
    const hint = `${file} の meta.component に ${path} の対象部品を指定してください`
    expect(
      typeof component === "function" || (typeof component === "object" && component !== null),
      hint,
    ).toBe(true)
    expect(targets, hint).toContain(component)
    expect(
      Object.keys(composeStories(story)),
      `${file} で通常状態の Story を公開してください`,
    ).not.toHaveLength(0)
  }
})

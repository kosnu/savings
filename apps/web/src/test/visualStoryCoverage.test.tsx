import { expect, test } from "vite-plus/test"

const featureEntries = import.meta.glob<Record<string, unknown>>("../features/*/index.ts", {
  eager: true,
})
const publicExports = new Set(Object.values(featureEntries).flatMap(Object.values))
const stories = import.meta.glob<{ component?: unknown; tags?: string[] }>(
  "../features/**/*.stories.{js,jsx,mjs,ts,tsx}",
  { import: "default" },
)

test("Feature が公開する UI を主役にした Story に visual-test が付いている", async () => {
  expect(Object.keys(stories).length).toBeGreaterThan(0)
  for (const [file, loadMeta] of Object.entries(stories)) {
    const { component, tags } = await loadMeta()
    expect(tags?.includes("visual-test") ?? false, file).toBe(
      component !== undefined && publicExports.has(component),
    )
  }
})

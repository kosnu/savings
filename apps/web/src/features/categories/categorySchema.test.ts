import { describe, expect, test } from "vite-plus/test"
import z from "zod"

import names from "../../../../../docs/harness/contracts/categories/names.json"
import { categoryEmojiSchema, categoryNameSchema } from "./categorySchema"

describe("categoryNameSchema", () => {
  test.each(names.examples)("$name", ({ given, then }) => {
    const result = categoryNameSchema.safeParse(given.categoryName)

    expect(result.success).toBe(then.accepted)
    expect(result.success ? [] : z.flattenError(result.error).formErrors).toEqual(then.errors)
  })
})

describe("categoryEmojiSchema", () => {
  test.each(["", "🍽️", "🥐", "👩🏽‍🍳", "🇯🇵", "1️⃣"])("空欄または絵文字1つを受け付ける: %s", (value) => {
    expect(categoryEmojiSchema.parse(value)).toBe(value)
  })

  test.each([" ", "食", "1", "🍽️食費", "🍜🍣", "🍽️ ", "🍜".repeat(17)])(
    "不正な入力を拒否する: %s",
    (value) => {
      expect(categoryEmojiSchema.safeParse(value).success).toBe(false)
    },
  )
})

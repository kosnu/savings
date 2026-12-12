import { describe, expect, test } from "vite-plus/test"
import z from "zod"

import names from "../../../../../docs/harness/contracts/categories/names.json"
import { categoryNameSchema } from "./categorySchema"

describe("categoryNameSchema", () => {
  test.each(names.examples)("$name", ({ given, then }) => {
    const result = categoryNameSchema.safeParse(given.categoryName)

    expect(result.success).toBe(then.accepted)
    expect(result.success ? [] : z.flattenError(result.error).formErrors).toEqual(then.errors)
  })
})

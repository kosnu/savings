import { describe, expect, test } from "vite-plus/test"
import z from "zod"

import amounts from "../../../../docs/harness/contracts/common/amount.json"
import { amountFieldSchema, optionalAmountFieldSchema, toAmountFormValue } from "./amount"

const errors = {
  empty: "Amount cannot be empty",
  notNumeric: "Amount must be a number",
  fraction: "Amount must be an integer",
  negative: "Amount must be a non-negative integer",
}

test.each(amounts.examples)("$name", ({ given, then }) => {
  const schema = given.required ? amountFieldSchema : optionalAmountFieldSchema
  expect(given.inputs.length).toBeGreaterThan(0)
  for (const input of given.inputs) {
    const result = schema.safeParse(input ?? undefined)
    if (then.error !== undefined) {
      expect(result.success).toBe(false)
      expect(result.error && z.flattenError(result.error).formErrors).toEqual([
        errors[then.error as keyof typeof errors],
      ])
    } else {
      expect(result.success).toBe(true)
      expect(result.data).toBe(then.amountYen ?? undefined)
    }
  }
})

describe("toAmountFormValue", () => {
  test("数値をフォーム値へ変換する", () => {
    expect(toAmountFormValue(1234)).toBe("1234")
  })

  test("undefinedは維持する", () => {
    expect(toAmountFormValue(undefined)).toBeUndefined()
  })
})

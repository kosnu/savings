import { describe, expect, test } from "vite-plus/test"
import z from "zod"

import formExamples from "../../../../../../docs/harness/contracts/payments/form.json"
import {
  PAYMENT_NOTE_MAX_LENGTH,
  paymentFormSchema,
  paymentFormSubmitSchema,
} from "../paymentFormSchema"

test.each(formExamples.examples)("$name", ({ given, then }) => {
  const input = {
    category: "",
    date: given.date === null ? undefined : new Date(`${given.date}T00:00:00`),
    amount: given.amount ?? undefined,
    note: "あ".repeat(given.noteLength),
  }

  expect(paymentFormSchema.safeParse(input).success).toBe(then.validDraft)
  expect(paymentFormSubmitSchema.safeParse(input).success).toBe(then.canSubmit)
})

describe("paymentFormSchema", () => {
  const data = {
    category: "hoge",
    date: new Date(2026, 9, 22),
    note: "test",
    amount: 10,
  }

  test("Valid data test", () => {
    {
      const result = paymentFormSchema.safeParse(data)
      expect(result.success).toBe(true)
      expect(result.data?.amount).toBe(10)
      expect(result.data?.date).toBeInstanceOf(Date)
    }
    {
      const result = paymentFormSchema.safeParse({ ...data, amount: 0 })
      expect(result.success).toBe(true)
      expect(result.data?.amount).toBe(0)
    }
    {
      const result = paymentFormSchema.safeParse({ ...data, amount: undefined })
      expect(result.success).toBe(true)
      expect(result.data?.amount).toBeUndefined()
    }
    {
      const result = paymentFormSchema.safeParse({ ...data, amount: "1234" })
      expect(result.success).toBe(true)
      expect(result.data?.amount).toBe(1234)
    }
  })

  test("should allow empty category", () => {
    const result = paymentFormSchema.safeParse({ ...data, category: "" })
    expect(result.success).toBe(true)
    expect(result.data?.category).toBe("")
  })

  test("should allow empty note", () => {
    const result = paymentFormSchema.safeParse({ ...data, note: "" })
    expect(result.success).toBe(true)
    expect(result.data?.note).toBe("")
  })

  test("should allow note with max length", () => {
    const note = "a".repeat(PAYMENT_NOTE_MAX_LENGTH)
    const result = paymentFormSchema.safeParse({ ...data, note })

    expect(result.success).toBe(true)
    expect(result.data?.note).toBe(note)
  })

  test("should fail when note exceeds max length", () => {
    const result = paymentFormSchema.safeParse({
      ...data,
      note: "a".repeat(PAYMENT_NOTE_MAX_LENGTH + 1),
    })

    expect(result.success).toBe(false)

    const error = result.error && z.flattenError(result.error).fieldErrors.note
    expect(error).toEqual([`Note must be ${PAYMENT_NOTE_MAX_LENGTH} characters or less`])
  })

  test("should fail when date is iso", () => {
    const result = paymentFormSchema.safeParse({
      ...data,
      date: "2024-01-01T00:00:00+09:00",
    })
    expect(result.success).toBe(false)

    const error = result.error && z.flattenError(result.error).fieldErrors.date
    expect(error).toEqual(["Date is invalid"])
  })

  test("should fail when date is invalid", () => {
    {
      const result = paymentFormSchema.safeParse({ ...data, date: "hoge" })
      expect(result.success).toBe(false)

      const error = result.error && z.flattenError(result.error).fieldErrors.date
      expect(error).toEqual(["Date is invalid"])
    }
  })

  test("should fail when date is empty", () => {
    const result = paymentFormSchema.safeParse({ ...data, date: "" })
    expect(result.success).toBe(false)

    const error = result.error && z.flattenError(result.error).fieldErrors.date
    expect(error).toEqual(["Date cannot be empty"])
  })

  test.each([
    { date: new Date(2022, 0, 1), valid: true },
    { date: new Date(2032, 11, 31, 23, 59, 59), valid: true },
    { date: new Date(2021, 11, 31), valid: false },
    { date: new Date(2033, 0, 1), valid: false },
    { date: new Date(NaN), valid: false },
  ])("入力中の日付 $date の有効性は $valid", ({ date, valid }) => {
    expect(paymentFormSchema.safeParse({ ...data, date }).success).toBe(valid)
  })
})

describe("paymentFormSubmitSchema", () => {
  const data = {
    category: "hoge",
    date: new Date(2026, 9, 22),
    note: "test",
    amount: 10,
  }

  test("Valid data test", () => {
    {
      const result = paymentFormSubmitSchema.safeParse(data)
      expect(result.success).toBe(true)
      expect(result.data?.amount).toBe(10)
      expect(result.data?.date).toBeInstanceOf(Date)
    }
    {
      const result = paymentFormSubmitSchema.safeParse({ ...data, amount: 0 })
      expect(result.success).toBe(true)
      expect(result.data?.amount).toBe(0)
    }
    {
      const result = paymentFormSubmitSchema.safeParse({
        ...data,
        category: "",
        note: "",
      })
      expect(result.success).toBe(true)
      expect(result.data?.category).toBe("")
      expect(result.data?.note).toBe("")
    }
    {
      const result = paymentFormSubmitSchema.safeParse({ ...data, amount: "1234" })
      expect(result.success).toBe(true)
      expect(result.data?.amount).toBe(1234)
    }
  })

  test("should fail when note exceeds max length", () => {
    const result = paymentFormSubmitSchema.safeParse({
      ...data,
      note: "a".repeat(PAYMENT_NOTE_MAX_LENGTH + 1),
    })

    expect(result.success).toBe(false)

    const error = result.error && z.flattenError(result.error).fieldErrors.note
    expect(error).toEqual([`Note must be ${PAYMENT_NOTE_MAX_LENGTH} characters or less`])
  })

  test.each([
    { date: new Date(2022, 0, 1), valid: true },
    { date: new Date(2032, 11, 31, 23, 59, 59), valid: true },
    { date: new Date(2021, 11, 31), valid: false },
    { date: new Date(2033, 0, 1), valid: false },
    { date: new Date(NaN), valid: false },
  ])("送信時の日付 $date の有効性は $valid", ({ date, valid }) => {
    expect(paymentFormSubmitSchema.safeParse({ ...data, date }).success).toBe(valid)
  })
})

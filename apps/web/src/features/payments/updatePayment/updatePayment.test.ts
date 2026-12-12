import { beforeEach, describe, expect, it, vi } from "vite-plus/test"

import mutationExamples from "../../../../../../docs/harness/contracts/payments/mutation.json"
import { updatePayment } from "./updatePayment"

const mockMaybeSingle = vi.fn()
const mockSelect = vi.fn(() => ({ maybeSingle: mockMaybeSingle }))
const mockBookEq = vi.fn(() => ({ select: mockSelect }))
const mockIdEq = vi.fn(() => ({ eq: mockBookEq }))
const mockUpdate = vi.fn((_payload: Record<string, unknown>) => ({ eq: mockIdEq }))
const mockFrom = vi.fn(() => ({ update: mockUpdate }))

vi.mock("../../../lib/supabase", () => ({
  getSupabaseClient: () => ({ from: mockFrom }),
}))

describe("updatePayment", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it.each(mutationExamples.examples)("$name", async ({ given, then }) => {
    mockMaybeSingle.mockResolvedValue({
      data: given.returnedId === null ? null : { id: given.returnedId },
      error: null,
    })

    const result = updatePayment(given.selectedBookId, given.paymentId, {
      amount: 1080,
      note: "dinner",
      categoryId: "11",
      date: new Date(2024, 8, 22),
    })

    if (then.succeeded) {
      await expect(result).resolves.toBeUndefined()
    } else {
      await expect(result).rejects.toThrow("Payment not found")
    }

    expect(mockFrom).toHaveBeenCalledWith("payments")
    expect(mockUpdate).toHaveBeenCalledWith({
      amount: 1080,
      note: "dinner",
      category_id: 11,
      date: "2024-09-22",
    })
    expect(mockUpdate.mock.calls[0]?.[0]).not.toHaveProperty("user_id")
    expect(mockUpdate.mock.calls[0]?.[0]).not.toHaveProperty("book_id")
    expect(mockIdEq).toHaveBeenCalledWith("id", given.paymentId)
    expect(mockBookEq).toHaveBeenCalledWith("book_id", given.selectedBookId)
    expect(mockSelect).toHaveBeenCalledWith("id")
  })

  it("Supabaseがエラーを返した場合にthrowする", async () => {
    const supabaseError = { message: "更新に失敗しました", code: "42501" }
    mockMaybeSingle.mockResolvedValue({ data: null, error: supabaseError })

    await expect(updatePayment(7, 1, { note: "updated" })).rejects.toEqual(supabaseError)
  })
})

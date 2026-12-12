import { beforeEach, describe, expect, it, vi } from "vite-plus/test"

import mutationExamples from "../../../../../../docs/harness/contracts/payments/mutation.json"
import { removePayment } from "./removePayment"

const mockMaybeSingle = vi.fn()
const mockSelect = vi.fn(() => ({ maybeSingle: mockMaybeSingle }))
const mockBookEq = vi.fn(() => ({ select: mockSelect }))
const mockIdEq = vi.fn(() => ({ eq: mockBookEq }))
const mockDelete = vi.fn(() => ({ eq: mockIdEq }))
const mockFrom = vi.fn(() => ({ delete: mockDelete }))

vi.mock("../../../lib/supabase", () => ({
  getSupabaseClient: () => ({ from: mockFrom }),
}))

describe("removePayment", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it.each(mutationExamples.examples)("$name", async ({ given, then }) => {
    mockMaybeSingle.mockResolvedValue({
      data: given.returnedId === null ? null : { id: given.returnedId },
      error: null,
    })

    const result = removePayment(given.selectedBookId, given.paymentId)

    if (then.succeeded) {
      await expect(result).resolves.toBeUndefined()
    } else {
      await expect(result).rejects.toThrow("Payment not found")
    }

    expect(mockFrom).toHaveBeenCalledWith("payments")
    expect(mockDelete).toHaveBeenCalled()
    expect(mockIdEq).toHaveBeenCalledWith("id", given.paymentId)
    expect(mockBookEq).toHaveBeenCalledWith("book_id", given.selectedBookId)
    expect(mockSelect).toHaveBeenCalledWith("id")
  })

  it("Supabaseがエラーを返した場合にthrowする", async () => {
    const supabaseError = { message: "削除に失敗しました", code: "42501" }
    mockMaybeSingle.mockResolvedValue({ data: null, error: supabaseError })

    await expect(removePayment(7, 1)).rejects.toEqual(supabaseError)
  })
})

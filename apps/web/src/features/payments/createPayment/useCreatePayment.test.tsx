import { beforeEach, describe, expect, it, vi } from "vite-plus/test"

import entryExamples from "../../../../../../docs/harness/contracts/payments/entry.json"
import { act, createTestQueryClient, renderHook, waitFor } from "../../../test/test-utils"
import { summaryQueryKeys } from "../../summaryByMonth"
import { paymentQueryKeys } from "../queryKeys"
import { useCreatePayment } from "./useCreatePayment"

const { mockFrom, mockInsert } = vi.hoisted(() => ({
  mockFrom: vi.fn(),
  mockInsert: vi.fn(),
}))

vi.mock("../../../lib/supabase", () => ({
  getSupabaseClient: () => ({ from: mockFrom }),
}))

describe("useCreatePayment", () => {
  beforeEach(() => {
    mockFrom.mockReset()
    mockFrom.mockReturnValue({ insert: mockInsert })
    mockInsert.mockReset()
  })

  it.each(entryExamples.examples)("$name", async ({ given, then }) => {
    const queryClient = createTestQueryClient()
    const invalidateQueries = vi
      .spyOn(queryClient, "invalidateQueries")
      .mockResolvedValue(undefined)
    const onSuccess = vi.fn()
    const onError = vi.fn()
    mockInsert.mockResolvedValue({ error: null })

    const { result } = renderHook(
      () => useCreatePayment(given.selectedBookId, onSuccess, onError),
      {
        queryClient,
      },
    )

    await act(async () => {
      const promise = result.current.createPayment({
        date: new Date(`${given.date}T00:00:00`),
        categoryId: given.category,
        note: given.note,
        amount: given.amountYen,
      })

      expect(promise).toBeInstanceOf(Promise)
      await promise
    })

    await waitFor(() => {
      expect(onSuccess).toHaveBeenCalledTimes(1)
    })
    expect(onError).not.toHaveBeenCalled()
    expect(mockFrom).toHaveBeenCalledWith("payments")
    expect(mockInsert).toHaveBeenCalledWith({
      amount: then.amountYen,
      book_id: then.bookId,
      category_id: then.categoryId,
      date: then.date,
      note: then.note,
    })
    expect(invalidateQueries).toHaveBeenCalledWith(
      { queryKey: paymentQueryKeys.book(then.bookId) },
      { throwOnError: true },
    )
    expect(invalidateQueries).toHaveBeenCalledWith(
      { queryKey: paymentQueryKeys.detailsBook(then.bookId) },
      { throwOnError: true },
    )
    expect(invalidateQueries).toHaveBeenCalledWith(
      { queryKey: summaryQueryKeys.totalExpendituresAll },
      { throwOnError: true },
    )
    expect(invalidateQueries).toHaveBeenCalledWith(
      { queryKey: summaryQueryKeys.categoryTotalsAll },
      { throwOnError: true },
    )
  })

  it("refetch失敗時にonErrorを呼んで作成成功扱いにしない", async () => {
    const queryClient = createTestQueryClient()
    const refetchError = new Error("refetch failed")
    vi.spyOn(queryClient, "invalidateQueries")
      .mockRejectedValueOnce(refetchError)
      .mockResolvedValue(undefined)
    const onSuccess = vi.fn()
    const onError = vi.fn()
    mockInsert.mockResolvedValue({ error: null })

    const { result } = renderHook(() => useCreatePayment(1, onSuccess, onError), {
      queryClient,
    })

    await act(async () => {
      await expect(
        result.current.createPayment({
          date: new Date(2025, 5, 1),
          categoryId: "10",
          note: "lunch",
          amount: 1000,
        }),
      ).rejects.toThrow(refetchError)
    })

    await waitFor(() => {
      expect(onError).toHaveBeenCalledWith(refetchError)
    })
    expect(onSuccess).not.toHaveBeenCalled()
  })

  it("失敗時にonErrorを呼んでinvalidateしない", async () => {
    const queryClient = createTestQueryClient()
    const invalidateQueries = vi
      .spyOn(queryClient, "invalidateQueries")
      .mockResolvedValue(undefined)
    const onSuccess = vi.fn()
    const onError = vi.fn()
    const error = new Error("failed")
    mockInsert.mockResolvedValue({ error })

    const { result } = renderHook(() => useCreatePayment(1, onSuccess, onError), {
      queryClient,
    })

    await act(async () => {
      await expect(
        result.current.createPayment({
          date: new Date(2025, 5, 1),
          categoryId: "10",
          note: "lunch",
          amount: 1000,
        }),
      ).rejects.toThrow(error)
    })

    await waitFor(() => {
      expect(onError).toHaveBeenCalledWith(error)
    })
    expect(onSuccess).not.toHaveBeenCalled()
    expect(invalidateQueries).not.toHaveBeenCalled()
  })
})

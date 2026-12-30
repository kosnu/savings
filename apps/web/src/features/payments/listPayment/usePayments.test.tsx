import { beforeEach, describe, expect, test, vi } from "vite-plus/test"

import { renderHook, waitFor } from "../../../test/test-utils"
import type { Payment } from "../../../types/payment"
import { fetchPaymentPage } from "./fetchPayments"
import { usePayments } from "./usePayments"

const dateRange: [Date, Date] = [new Date(2025, 5, 1), new Date(2025, 5, 30)]
const defaultCacheScope = "default"

vi.mock("../../../utils/useDateRange", () => ({
  useDateRange: () => ({
    date: dateRange[0],
    dateRange,
  }),
}))

vi.mock("./fetchPayments", () => ({
  fetchPaymentPage: vi.fn(),
}))

function buildPayment(id: number): Payment {
  return {
    id,
    amount: 1000 + id,
    categoryId: 10,
    date: new Date(2025, 5, id),
    note: `payment ${id}`,
    bookId: 1,
    createdDate: new Date("2025-06-01T00:00:00.000Z"),
    updatedDate: new Date("2025-06-01T00:00:00.000Z"),
  }
}

describe("usePayments", () => {
  beforeEach(() => {
    vi.mocked(fetchPaymentPage).mockReset()
  })

  test("カテゴリIDを指定するとカテゴリ条件を渡して支払い一覧を取得する", async () => {
    const payment = buildPayment(1)
    vi.mocked(fetchPaymentPage).mockResolvedValue({ payments: [payment], nextCursor: null })

    const { result } = renderHook(() =>
      usePayments(1, { cacheScope: defaultCacheScope, categoryId: 10 }),
    )

    await waitFor(() => {
      expect(result.current.data).toEqual([payment])
    })
    expect(fetchPaymentPage).toHaveBeenCalledTimes(1)
    expect(fetchPaymentPage).toHaveBeenCalledWith(1, dateRange, 10, null)
  })

  test("カテゴリIDが変わると別queryとして取得し直す", async () => {
    const firstPayment = buildPayment(1)
    const secondPayment = buildPayment(2)
    vi.mocked(fetchPaymentPage)
      .mockResolvedValueOnce({ payments: [firstPayment], nextCursor: null })
      .mockResolvedValueOnce({ payments: [secondPayment], nextCursor: null })

    const { result, rerender } = renderHook(
      ({ categoryId }: { categoryId: number }) =>
        usePayments(1, { cacheScope: defaultCacheScope, categoryId }),
      {
        initialProps: { categoryId: 10 },
      },
    )

    await waitFor(() => {
      expect(result.current.data).toEqual([firstPayment])
    })

    rerender({ categoryId: 20 })

    await waitFor(() => {
      expect(fetchPaymentPage).toHaveBeenCalledTimes(2)
    })
    expect(fetchPaymentPage).toHaveBeenNthCalledWith(1, 1, dateRange, 10, null)
    expect(fetchPaymentPage).toHaveBeenNthCalledWith(2, 1, dateRange, 20, null)
  })

  test("同じcacheScopeでは同じ年月とカテゴリ条件のqueryを再利用する", async () => {
    const payment = buildPayment(1)
    vi.mocked(fetchPaymentPage).mockResolvedValue({ payments: [payment], nextCursor: null })

    const { result, rerender } = renderHook(
      ({ cacheScope }: { cacheScope: string }) => usePayments(1, { cacheScope, categoryId: 10 }),
      {
        initialProps: { cacheScope: "payments-page-1" },
      },
    )

    await waitFor(() => {
      expect(result.current.data).toEqual([payment])
    })

    rerender({ cacheScope: "payments-page-1" })

    await waitFor(() => {
      expect(result.current.data).toEqual([payment])
    })
    expect(fetchPaymentPage).toHaveBeenCalledTimes(1)
  })

  test("cacheScopeが変わると別queryとして取得し直す", async () => {
    const firstPayment = buildPayment(1)
    const secondPayment = buildPayment(2)
    vi.mocked(fetchPaymentPage)
      .mockResolvedValueOnce({ payments: [firstPayment], nextCursor: null })
      .mockResolvedValueOnce({ payments: [secondPayment], nextCursor: null })

    const { result, rerender } = renderHook(
      ({ cacheScope }: { cacheScope: string }) => usePayments(1, { cacheScope, categoryId: 10 }),
      {
        initialProps: { cacheScope: "payments-page-1" },
      },
    )

    await waitFor(() => {
      expect(result.current.data).toEqual([firstPayment])
    })

    rerender({ cacheScope: "payments-page-2" })

    await waitFor(() => {
      expect(result.current.data).toEqual([secondPayment])
    })
    expect(fetchPaymentPage).toHaveBeenCalledTimes(2)
  })

  test("カテゴリ条件なしではカテゴリ条件を渡さない", async () => {
    const payment = buildPayment(1)
    vi.mocked(fetchPaymentPage).mockResolvedValue({ payments: [payment], nextCursor: null })

    const { result } = renderHook(() => usePayments(1, { cacheScope: defaultCacheScope }))

    await waitFor(() => {
      expect(result.current.data).toEqual([payment])
    })
    expect(fetchPaymentPage).toHaveBeenCalledWith(1, dateRange, undefined, null)
  })

  test("Book IDが変わると別queryとして取得し直す", async () => {
    vi.mocked(fetchPaymentPage).mockResolvedValue({ payments: [], nextCursor: null })

    const { rerender } = renderHook(
      ({ bookId }: { bookId: number }) => usePayments(bookId, { cacheScope: defaultCacheScope }),
      {
        initialProps: { bookId: 1 },
      },
    )

    await waitFor(() => {
      expect(fetchPaymentPage).toHaveBeenCalledTimes(1)
    })

    rerender({ bookId: 2 })

    await waitFor(() => {
      expect(fetchPaymentPage).toHaveBeenCalledTimes(2)
    })
    expect(fetchPaymentPage).toHaveBeenNthCalledWith(1, 1, dateRange, undefined, null)
    expect(fetchPaymentPage).toHaveBeenNthCalledWith(2, 2, dateRange, undefined, null)
  })
})

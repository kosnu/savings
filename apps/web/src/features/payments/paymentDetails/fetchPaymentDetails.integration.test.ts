import { HttpResponse, http } from "msw"
import { beforeEach, describe, expect, it, vi } from "vite-plus/test"

import readExamples from "../../../../../../docs/harness/contracts/payments/read.json"
import { payments } from "../../../test/data/payments"
import { createPaymentHandlers } from "../../../test/msw/handlers/payments"
import { server } from "../../../test/msw/server"
import { supabaseTestClient } from "../../../test/utils/createSupabaseTestClient"
import { mapPaymentToRow } from "../../../test/utils/mapPaymentToRow"
import { fetchPaymentDetails } from "./fetchPaymentDetails"

vi.mock("../../../lib/supabase", () => ({
  getSupabaseClient: () => supabaseTestClient,
}))

describe("fetchPaymentDetails", () => {
  beforeEach(() => {
    server.resetHandlers(...createPaymentHandlers())
  })

  it("支払い詳細とカテゴリを 1 件取得して Date に変換する", async () => {
    const payment = await fetchPaymentDetails(1, 1)

    expect(payment).not.toBeNull()
    expect(payment?.id).toBe(1)
    expect(payment?.bookId).toBe(1)
    expect(payment?.date).toBeInstanceOf(Date)
    expect(payment?.createdDate).toBeInstanceOf(Date)
    expect(payment?.updatedDate).toBeInstanceOf(Date)
    expect(payment?.category).toEqual({
      id: 10,
      name: "Food",
      emoji: null,
    })
  })

  it("カテゴリ未設定の支払いは category を null にする", async () => {
    server.resetHandlers(
      ...createPaymentHandlers({
        initialRows: [
          {
            ...mapPaymentToRow(payments[0]),
            category_id: null,
          },
        ],
      }),
    )

    const payment = await fetchPaymentDetails(1, 1)

    expect(payment).not.toBeNull()
    expect(payment?.category).toBeNull()
  })

  it("同じbookに属さないカテゴリは支払い詳細のcategoryに結合しない", async () => {
    server.resetHandlers(
      ...createPaymentHandlers({
        initialRows: [
          {
            ...mapPaymentToRow(payments[0]),
            category_id: 40,
          },
        ],
      }),
    )

    const payment = await fetchPaymentDetails(1, 1)

    expect(payment).not.toBeNull()
    expect(payment?.category).toBeNull()
  })

  it("対象が存在しないときは null を返す", async () => {
    const payment = await fetchPaymentDetails(1, 999)

    expect(payment).toBeNull()
  })

  it("レスポンス shape が不正ならエラーにする", async () => {
    server.use(
      http.get("*/rest/v1/payments*", () => {
        return HttpResponse.json({
          id: "invalid",
          amount: 1000,
          date: "2025-06-02",
          book_id: 1,
          category: null,
        })
      }),
    )

    await expect(fetchPaymentDetails(1, 1)).rejects.toThrow("Invalid payment details response")
  })

  it("Payment IDとselected Book IDを取得条件にする", async () => {
    const requestCapture: { url: URL | null } = { url: null }
    server.use(
      http.get("*/rest/v1/payments*", ({ request }) => {
        requestCapture.url = new URL(request.url)
        return HttpResponse.json(null)
      }),
    )

    await fetchPaymentDetails(42, 10)

    expect(requestCapture.url?.searchParams.get("select")).toContain("emoji")
    expect(requestCapture.url?.searchParams.get("id")).toBe("eq.10")
    expect(requestCapture.url?.searchParams.get("book_id")).toBe("eq.42")
  })

  it.each(readExamples.examples)("$name", async ({ given, then }) => {
    const row = {
      ...mapPaymentToRow(payments[0]),
      id: given.paymentId,
      book_id: given.paymentBookId,
      category: null,
    }
    server.use(http.get("*/rest/v1/payments*", () => HttpResponse.json(row)))

    const result = fetchPaymentDetails(given.selectedBookId, given.paymentId)
    if (then.accepted) {
      await expect(result).resolves.toMatchObject({
        id: given.paymentId,
        bookId: given.selectedBookId,
      })
    } else {
      await expect(result).rejects.toThrow("Invalid payment details response")
    }
  })
})

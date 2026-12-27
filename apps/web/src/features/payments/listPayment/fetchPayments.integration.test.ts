import { HttpResponse, http } from "msw"
import { beforeEach, describe, expect, it, vi } from "vite-plus/test"

import readExamples from "../../../../../../docs/harness/contracts/payments/read.json"
import { payments } from "../../../test/data/payments"
import { createPaymentHandlers } from "../../../test/msw/handlers/payments"
import { server } from "../../../test/msw/server"
import { supabaseTestClient } from "../../../test/utils/createSupabaseTestClient"
import { mapPaymentToRow } from "../../../test/utils/mapPaymentToRow"
import { fetchPayments } from "./fetchPayments"

vi.mock("../../../lib/supabase", () => ({
  getSupabaseClient: () => supabaseTestClient,
}))

describe("fetchPayments", () => {
  beforeEach(() => {
    server.resetHandlers(...createPaymentHandlers())
  })

  it("date, createdDate, updatedDateをDateオブジェクトに変換する", async () => {
    const fetchedPayments = await fetchPayments(1, [null, null])

    for (const payment of fetchedPayments) {
      expect(payment.date).toBeInstanceOf(Date)
      expect(payment.createdDate).toBeInstanceOf(Date)
      expect(payment.updatedDate).toBeInstanceOf(Date)
    }
  })

  it("nullのcategory_idをnullに変換する", async () => {
    const fetchedPayments = await fetchPayments(1, [null, null])

    for (const payment of fetchedPayments) {
      expect(payment.categoryId).toSatisfy((v) => v === null || typeof v === "number")
    }
  })

  it("JOINしたカテゴリ情報を支払いに含める", async () => {
    const fetchedPayments = await fetchPayments(1, [null, null])

    expect(fetchedPayments.find((payment) => payment.categoryId === 10)?.category).toEqual({
      id: 10,
      name: "Food",
      emoji: null,
    })
  })

  it("カテゴリ未設定の支払いはcategoryをnullに変換する", async () => {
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

    const fetchedPayments = await fetchPayments(1, [null, null])

    expect(fetchedPayments[0]?.categoryId).toBeNull()
    expect(fetchedPayments[0]?.category).toBeNull()
  })

  it("nullのnoteを空文字に変換する", async () => {
    const fetchedPayments = await fetchPayments(1, [null, null])

    for (const payment of fetchedPayments) {
      expect(typeof payment.note).toBe("string")
    }
  })

  it("startDateを指定するとそれ以降の支払いのみ返す", async () => {
    const fetchedPayments = await fetchPayments(1, [new Date("2025-04-01"), null])

    expect(fetchedPayments).toHaveLength(3) // id:2, id:1, id:3
  })

  it("endDateを指定するとそれ以前の支払いのみ返す", async () => {
    const fetchedPayments = await fetchPayments(1, [null, new Date("2025-05-31")])

    expect(fetchedPayments).toHaveLength(2) // id:3, id:4
  })

  it("startDate と endDate を両方指定すると範囲内のみ返す", async () => {
    const fetchedPayments = await fetchPayments(1, [new Date("2025-04-01"), new Date("2025-05-31")])

    expect(fetchedPayments).toHaveLength(1) // id:3
  })

  it("登録済みカテゴリIDを指定するとcategory_idのeq条件を送る", async () => {
    const requestCapture: { url: URL | null } = { url: null }
    server.use(
      http.get("*/rest/v1/payments*", ({ request }) => {
        requestCapture.url = new URL(request.url)

        return HttpResponse.json([])
      }),
    )

    await fetchPayments(1, [null, null], { categoryId: 10 })

    expect(requestCapture.url?.searchParams.get("category_id")).toBe("eq.10")
  })

  it("カテゴリ未設定を指定するとcategory_idのis null条件を送る", async () => {
    const requestCapture: { url: URL | null } = { url: null }
    server.use(
      http.get("*/rest/v1/payments*", ({ request }) => {
        requestCapture.url = new URL(request.url)

        return HttpResponse.json([])
      }),
    )

    await fetchPayments(1, [null, null], { categoryId: null })

    expect(requestCapture.url?.searchParams.get("category_id")).toBe("is.null")
  })

  it("年月条件とカテゴリ条件を併用する", async () => {
    const requestCapture: { url: URL | null } = { url: null }
    server.use(
      http.get("*/rest/v1/payments*", ({ request }) => {
        requestCapture.url = new URL(request.url)

        return HttpResponse.json([])
      }),
    )

    await fetchPayments(1, [new Date("2025-04-01"), new Date("2025-04-30")], {
      categoryId: 10,
    })

    expect(requestCapture.url?.searchParams.getAll("date")).toEqual([
      "gte.2025-04-01",
      "lte.2025-04-30",
    ])
    expect(requestCapture.url?.searchParams.get("category_id")).toBe("eq.10")
  })

  it("カテゴリ条件なしではcategory_id条件を送らない", async () => {
    const requestCapture: { url: URL | null } = { url: null }
    server.use(
      http.get("*/rest/v1/payments*", ({ request }) => {
        requestCapture.url = new URL(request.url)

        return HttpResponse.json([])
      }),
    )

    await fetchPayments(1, [null, null])

    expect(requestCapture.url?.searchParams.has("category_id")).toBe(false)
  })

  it("カテゴリ情報をJOINするselectを送る", async () => {
    const requestCapture: { url: URL | null } = { url: null }
    server.use(
      http.get("*/rest/v1/payments*", ({ request }) => {
        requestCapture.url = new URL(request.url)

        return HttpResponse.json([])
      }),
    )

    await fetchPayments(1, [null, null])

    expect(requestCapture.url?.searchParams.get("select")).toContain(
      "category:categories!payments_category_id_fkey",
    )
    expect(requestCapture.url?.searchParams.get("select")).toContain("emoji")
  })

  it("直近取得ではBook・降順・5件上限を指定し、年月とカテゴリで絞らない", async () => {
    const requests: URL[] = []
    server.use(
      http.get("*/rest/v1/payments*", ({ request }) => {
        requests.push(new URL(request.url))
        return HttpResponse.json([])
      }),
    )
    await fetchPayments(42, [null, null], { limit: 5 })
    expect(requests).toHaveLength(1)
    const params = requests[0]!.searchParams
    expect(params.get("book_id")).toBe("eq.42")
    expect(params.get("limit")).toBe("5")
    expect(params.get("order")).toBe("date.desc,id.desc")
    expect(params.has("date")).toBe(false)
    expect(params.has("category_id")).toBe(false)
  })

  it("selected Book IDを取得条件にする", async () => {
    const requestCapture: { url: URL | null } = { url: null }
    server.use(
      http.get("*/rest/v1/payments*", ({ request }) => {
        requestCapture.url = new URL(request.url)
        return HttpResponse.json([])
      }),
    )

    await fetchPayments(42, [null, null])

    expect(requestCapture.url?.searchParams.get("book_id")).toBe("eq.42")
  })

  it.each(readExamples.examples)("$name", async ({ given, then }) => {
    const row = {
      ...mapPaymentToRow(payments[0]),
      id: given.paymentId,
      book_id: given.paymentBookId,
      category: null,
    }
    server.use(http.get("*/rest/v1/payments*", () => HttpResponse.json([row])))

    const result = fetchPayments(given.selectedBookId, [null, null])
    if (then.accepted) {
      await expect(result).resolves.toMatchObject([
        { id: given.paymentId, bookId: given.selectedBookId },
      ])
    } else {
      await expect(result).rejects.toThrow("Invalid payments response")
    }
  })
})

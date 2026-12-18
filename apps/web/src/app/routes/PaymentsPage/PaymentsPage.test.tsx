import { composeStories } from "@storybook/react-vite"
import { createRoute } from "@tanstack/react-router"
import { HttpResponse, http } from "msw"
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test"

import { selectedBookQueryKeys } from "../../../features/books/selectedBookQueryKeys"
import { categoryQueryKeys } from "../../../features/categories"
import {
  PAYMENT_SEARCH_CATEGORY_NONE_VALUE,
  paymentQueryKeys,
  paymentsSearchSchema,
} from "../../../features/payments"
import { categories, entertainmentCat, foodCat } from "../../../test/data/categories"
import { monthlyBudgets } from "../../../test/data/monthlyBudgets"
import { payments } from "../../../test/data/payments"
import { renderWithRouter } from "../../../test/helpers/renderWithRouter"
import { createBookHandlers } from "../../../test/msw/handlers/books"
import { createCategoryHandlers } from "../../../test/msw/handlers/categories"
import { createMonthlyBudgetHandlers } from "../../../test/msw/handlers/monthlyBudgets"
import { createPaymentHandlers } from "../../../test/msw/handlers/payments"
import { server } from "../../../test/msw/server"
import {
  createTestQueryClient,
  render,
  screen,
  type TestUser,
  waitFor,
  within,
} from "../../../test/test-utils"
import { mapPaymentToRow } from "../../../test/utils/mapPaymentToRow"
import { HomePage } from "../HomePage"
import * as stories from "./PaymentPage.stories"
import { PaymentsPage } from "./PaymentsPage"

const { Default } = composeStories(stories)
const createdPaymentFormInput = {
  amount: 54321,
  categoryName: foodCat.name,
  date: "2025/06/15",
  note: "作成テスト用の支払い",
}
const createdPayment = mapPaymentToRow({
  id: 999,
  categoryId: foodCat.id,
  note: createdPaymentFormInput.note,
  amount: createdPaymentFormInput.amount,
  date: new Date("2025-06-15T00:00:00+09:00"),
  bookId: 1,
  createdDate: new Date("2025-06-15T12:00:00+09:00"),
  updatedDate: new Date("2025-06-15T12:00:00+09:00"),
})
const initialPaymentRows = payments.map(mapPaymentToRow)
const initialCurrentMonthPaymentRows = initialPaymentRows.filter((payment) =>
  payment.date.startsWith("2025-06-"),
)
const currentMonthPaymentsQueryDate = new Date(2025, 5, 1).toISOString()
const paymentsPageCacheScopeId = "00000000-0000-4000-8000-000000000000"
const paymentsPageCacheScope = `payments-page-${paymentsPageCacheScopeId}`
const uncategorizedPayment = mapPaymentToRow({
  ...payments[0],
  id: 1000,
  categoryId: null,
  note: "未設定の支払い",
})

function createStoryElement(queryClient = createTestQueryClient()) {
  return {
    queryClient,
    element: <Default />,
  }
}

function renderStory() {
  const { element, queryClient } = createStoryElement()
  const view = render(element, { queryClient })

  return {
    ...view,
    rerenderStory: () => view.rerender(<Default />),
  }
}

function renderPaymentsPageRoute(initialEntry: string) {
  const queryClient = createTestQueryClient()
  queryClient.setQueryData(categoryQueryKeys.list, categories)
  queryClient.setQueryData(
    paymentQueryKeys.list(1, paymentsPageCacheScope, currentMonthPaymentsQueryDate, foodCat.id),
    initialCurrentMonthPaymentRows.filter((payment) => payment.category_id === foodCat.id),
    { updatedAt: 0 },
  )
  queryClient.setQueryData(
    paymentQueryKeys.list(
      1,
      paymentsPageCacheScope,
      currentMonthPaymentsQueryDate,
      entertainmentCat.id,
    ),
    [],
    { updatedAt: 0 },
  )
  queryClient.setQueryData(
    paymentQueryKeys.list(1, paymentsPageCacheScope, currentMonthPaymentsQueryDate, null),
    [uncategorizedPayment],
    { updatedAt: 0 },
  )

  const view = renderWithRouter(
    initialEntry,
    (root) => {
      const authenticatedRoute = createRoute({
        getParentRoute: () => root,
        id: "authenticated",
      })

      const paymentsRoute = createRoute({
        getParentRoute: () => authenticatedRoute,
        path: "/payments",
        component: PaymentsPage,
        validateSearch: paymentsSearchSchema,
      })

      const paymentDetailsRoute = createRoute({
        getParentRoute: () => paymentsRoute,
        path: "details/$paymentId",
      })

      // 固定routerのStoryでは表せないページ間の復帰を、実際の両ページで確認する。
      const homeRoute = createRoute({
        getParentRoute: () => root,
        path: "/",
        component: HomePage,
        validateSearch: paymentsSearchSchema.pick({ year: true, month: true }),
      })

      return [
        homeRoute,
        authenticatedRoute.addChildren([paymentsRoute.addChildren([paymentDetailsRoute])]),
      ]
    },
    { queryClient },
  )

  return {
    queryClient,
    ...view,
  }
}

async function selectCategoryFilterOption(user: TestUser, optionName: string | RegExp) {
  await user.click(await screen.findByRole("combobox", { name: /category filter/i }))

  const listbox = await screen.findByRole("listbox")
  await waitFor(() => {
    expect(within(listbox).queryByRole("option", { name: /loading/i })).not.toBeInTheDocument()
  })

  await user.click(await within(listbox).findByRole("option", { name: optionName }))
}

function lastRequest(requests: URL[]): URL | undefined {
  return requests[requests.length - 1]
}

describe("PaymentsPage", () => {
  beforeEach(() => {
    vi.spyOn(crypto, "randomUUID").mockReturnValue(paymentsPageCacheScopeId)
    server.resetHandlers(
      ...createBookHandlers(),
      ...createPaymentHandlers({
        initialRows: initialPaymentRows,
        create: {
          response: createdPayment,
        },
      }),
      ...createCategoryHandlers(),
      ...createMonthlyBudgetHandlers({
        get: { response: { ...monthlyBudgets[2], amount: 25000 } },
      }),
    )
  })

  afterEach(() => {
    server.resetHandlers()
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  test("一覧の対象を示すページ見出しを1つ表示する", async () => {
    renderStory()
    expect(await screen.findByRole("heading", { level: 1, name: "Payments" })).toBeInTheDocument()
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1)
  })

  test("ブック取得失敗から選択中の年月とカテゴリを維持して復帰する", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    server.use(...createBookHandlers({ error: true }))
    const { router, user } = renderPaymentsPageRoute("/payments?year=2025&month=4&category=10")

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not load current book information.",
    )
    const search = screen.getByLabelText("Search filters")
    expect(within(search).getByRole("combobox", { name: "Month" })).toHaveTextContent("April")
    expect(within(search).getByRole("combobox", { name: "Category filter" })).toHaveTextContent(
      "Food",
    )
    expect(screen.queryByRole("button", { name: "Create payment" })).not.toBeInTheDocument()

    server.use(...createBookHandlers())
    await user.click(screen.getByRole("button", { name: "Try again" }))

    expect(await screen.findByRole("button", { name: /スーパー/ })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Create payment" })).toBeInTheDocument()
    expect(screen.getByLabelText("Search filters")).toBe(search)
    expect(screen.getByRole("region", { name: "Payments" })).toHaveFocus()
    expect(router.state.location.search).toEqual({ year: "2025", month: "4", category: "10" })
  })

  test("明細を同じ条件で再試行し、再失敗後にも復帰できる", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    const requests: URL[] = []
    const aprilPaymentRows = initialPaymentRows.filter(
      (payment) => payment.date.startsWith("2025-04-") && payment.category_id === foodCat.id,
    )
    server.use(
      http.get("*/rest/v1/payments", ({ request }) => {
        requests.push(new URL(request.url))
        if (requests.length <= 2) {
          return HttpResponse.json({ message: "Failed to fetch payments." }, { status: 500 })
        }

        return HttpResponse.json(aprilPaymentRows)
      }),
    )
    const { router, user } = renderPaymentsPageRoute("/payments?year=2025&month=4&category=10")
    const list = await screen.findByLabelText("payment-list")

    expect(await within(list).findByRole("alert")).toHaveTextContent("Could not load payments.")
    await user.click(within(list).getByRole("button", { name: "Try again" }))
    await waitFor(() => expect(requests).toHaveLength(2))
    expect(await within(list).findByRole("alert")).toHaveTextContent("Could not load payments.")

    await user.click(await within(list).findByRole("button", { name: "Try again" }))

    expect(await within(list).findByRole("button", { name: /スーパー/ })).toBeInTheDocument()
    expect(list).toHaveFocus()
    expect(router.state.location.search).toEqual({ year: "2025", month: "4", category: "10" })
    expect(requests).toHaveLength(3)
    for (const request of requests) {
      expect(request.searchParams.getAll("date")).toEqual(["gte.2025-04-01", "lte.2025-04-30"])
      expect(request.searchParams.get("category_id")).toBe("eq.10")
    }
  })

  test("年月とカテゴリを組み合わせて変更しても他の検索条件を保持する", async () => {
    const requests: URL[] = []
    server.use(
      http.get("*/rest/v1/payments", ({ request }) => {
        const url = new URL(request.url)
        requests.push(url)
        if (
          url.searchParams.get("category_id") === "eq.10" &&
          url.searchParams.getAll("date").includes("gte.2025-06-01")
        ) {
          return HttpResponse.json([initialPaymentRows[0]])
        }
      }),
    )
    const { user } = renderStory()
    const search = await screen.findByLabelText("Search filters")

    expect(within(search).getByRole("group", { name: "Payment month" })).toBeInTheDocument()
    expect(within(search).getByRole("combobox", { name: "Year" })).toHaveTextContent("2025")
    await selectCategoryFilterOption(user, "Food")
    await waitFor(() =>
      expect(lastRequest(requests)?.searchParams.get("category_id")).toBe("eq.10"),
    )
    const paymentList = await screen.findByLabelText("payment-list")
    await waitFor(() => {
      expect(within(paymentList).getAllByRole("button", { name: /コンビニ/ })).toHaveLength(1)
    })

    await user.click(within(search).getByRole("combobox", { name: "Month" }))
    await user.click(await screen.findByRole("option", { name: "April" }))

    expect(await within(paymentList).findByRole("button", { name: /スーパー/ })).toBeInTheDocument()
    await waitFor(() => {
      expect(lastRequest(requests)?.searchParams.getAll("date")).toEqual([
        "gte.2025-04-01",
        "lte.2025-04-30",
      ])
      expect(lastRequest(requests)?.searchParams.get("category_id")).toBe("eq.10")
    })

    await user.click(within(search).getByRole("combobox", { name: "Year" }))
    await user.click(await screen.findByRole("option", { name: "2024" }))

    expect(await screen.findByText("No payments found.")).toBeInTheDocument()
    await waitFor(() => {
      expect(lastRequest(requests)?.searchParams.getAll("date")).toEqual([
        "gte.2024-04-01",
        "lte.2024-04-30",
      ])
      expect(lastRequest(requests)?.searchParams.get("category_id")).toBe("eq.10")
    })
    expect(within(search).getByRole("combobox", { name: /category filter/i })).toHaveTextContent(
      "Food",
    )

    await selectCategoryFilterOption(user, "All categories")
    await waitFor(() => {
      expect(lastRequest(requests)?.searchParams.has("category_id")).toBe(false)
      expect(lastRequest(requests)?.searchParams.getAll("date")).toEqual([
        "gte.2024-04-01",
        "lte.2024-04-30",
      ])
    })
  })

  test("selected Bookの解決中はPayment APIを呼ばない", async () => {
    let paymentRequestCount = 0
    server.resetHandlers(...createBookHandlers({ durationOrMode: "infinite" }))
    server.use(
      http.get("*/rest/v1/payments*", () => {
        paymentRequestCount += 1
        return HttpResponse.json([])
      }),
    )

    const { queryClient } = renderPaymentsPageRoute("/payments?year=2025&month=6")

    await waitFor(() => {
      expect(
        queryClient.getQueryState(selectedBookQueryKeys.selected("mock-user-id"))?.fetchStatus,
      ).toBe("fetching")
    })
    expect(paymentRequestCount).toBe(0)
    expect(screen.queryByLabelText("payment-list")).not.toBeInTheDocument()
  })

  test("selected Bookの取得失敗時はPayment APIを呼ばない", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined)
    let paymentRequestCount = 0
    server.resetHandlers(...createBookHandlers({ error: true }))
    server.use(
      http.get("*/rest/v1/payments*", () => {
        paymentRequestCount += 1
        return HttpResponse.json([])
      }),
    )

    const { queryClient } = renderPaymentsPageRoute("/payments?year=2025&month=6")

    await waitFor(() => {
      expect(
        queryClient.getQueryState(selectedBookQueryKeys.selected("mock-user-id"))?.status,
      ).toBe("error")
    })
    expect(paymentRequestCount).toBe(0)
    expect(screen.queryByLabelText("payment-list")).not.toBeInTheDocument()
  })

  test("解決したselected Book IDを一覧取得と作成へ渡す", async () => {
    const paymentGetRequests: URL[] = []
    let createRequestBody: Record<string, unknown> | undefined
    server.resetHandlers(
      ...createBookHandlers({
        response: {
          book_id: 42,
          is_default: true,
          books: { id: 42, name: "Selected Book" },
        },
      }),
      ...createPaymentHandlers(),
      ...createCategoryHandlers(),
      ...createMonthlyBudgetHandlers(),
    )
    server.use(
      http.get("*/rest/v1/payments*", ({ request }) => {
        paymentGetRequests.push(new URL(request.url))
        return HttpResponse.json([])
      }),
      http.post("*/rest/v1/payments*", async ({ request }) => {
        createRequestBody = (await request.json()) as Record<string, unknown>
        return HttpResponse.json([{ id: 999, ...createRequestBody }], { status: 201 })
      }),
    )

    const { user } = renderPaymentsPageRoute("/payments?year=2025&month=6")

    await waitFor(() => {
      expect(paymentGetRequests.some((url) => url.searchParams.get("book_id") === "eq.42")).toBe(
        true,
      )
    })
    await user.click(await screen.findByRole("button", { name: /create payment/i }))
    const createDialog = await screen.findByRole("dialog", { name: /create payment/i })
    await user.type(within(createDialog).getByLabelText(/amount/i), "1080")
    await user.click(within(createDialog).getByRole("button", { name: /^create$/i }))

    await waitFor(() => {
      expect(createRequestBody?.book_id).toBe(42)
      expect(screen.queryByRole("dialog", { name: /create payment/i })).not.toBeInTheDocument()
    })
    const bookScopedRequests = paymentGetRequests.filter((url) => url.searchParams.has("book_id"))
    expect(bookScopedRequests.length).toBeGreaterThanOrEqual(2)
    expect(bookScopedRequests.every((url) => url.searchParams.get("book_id") === "eq.42")).toBe(
      true,
    )
  })

  test("初期URL searchの登録済みカテゴリIDを一覧取得条件に反映する", async () => {
    const requestCapture: { url: URL | null } = { url: null }
    server.use(
      http.get("*/rest/v1/payments*", ({ request }) => {
        requestCapture.url = new URL(request.url)

        return HttpResponse.json([])
      }),
    )

    renderPaymentsPageRoute("/payments?year=2025&month=6&category=10")

    await waitFor(() => {
      expect(requestCapture.url?.searchParams.get("category_id")).toBe("eq.10")
    })
  })

  test("初期URL searchのカテゴリ未設定を一覧取得条件に反映する", async () => {
    const requestCapture: { url: URL | null } = { url: null }
    server.use(
      http.get("*/rest/v1/payments*", ({ request }) => {
        requestCapture.url = new URL(request.url)

        return HttpResponse.json([])
      }),
    )

    renderPaymentsPageRoute(
      `/payments?year=2025&month=6&category=${PAYMENT_SEARCH_CATEGORY_NONE_VALUE}`,
    )

    await waitFor(() => {
      expect(requestCapture.url?.searchParams.get("category_id")).toBe("is.null")
    })
  })

  test("カテゴリ変更時はRouter searchを更新して一覧取得条件へ反映する", async () => {
    const requests: URL[] = []
    server.use(
      http.get("*/rest/v1/payments*", ({ request }) => {
        requests.push(new URL(request.url))

        return HttpResponse.json([])
      }),
    )
    const { router, user } = renderPaymentsPageRoute("/payments?year=2025&month=6")

    await selectCategoryFilterOption(user, "Food")

    await waitFor(() => {
      expect(screen.getByRole("combobox", { name: /category filter/i })).toHaveTextContent("Food")
      expect(router.state.location.search).toEqual({
        year: "2025",
        month: "6",
        category: "10",
      })
      expect(requests.some((url) => url.searchParams.get("category_id") === "eq.10")).toBe(true)
    })
  })

  test("ユーザー操作で登録済みカテゴリを選ぶと該当する支払いだけを表示する", async () => {
    const requests: URL[] = []
    server.use(
      http.get("*/rest/v1/payments*", ({ request }) => {
        const url = new URL(request.url)
        requests.push(url)

        if (url.searchParams.get("category_id") === `eq.${foodCat.id}`) {
          return HttpResponse.json(
            initialCurrentMonthPaymentRows.filter((payment) => payment.category_id === foodCat.id),
          )
        }

        return HttpResponse.json(initialCurrentMonthPaymentRows)
      }),
    )
    const { router, user } = renderPaymentsPageRoute("/payments?year=2025&month=6")

    await selectCategoryFilterOption(user, foodCat.name)

    await waitFor(() => {
      expect(router.state.location.search).toEqual({
        year: "2025",
        month: "6",
        category: String(foodCat.id),
      })
      expect(requests.some((url) => url.searchParams.get("category_id") === "eq.10")).toBe(true)
    })

    const paymentList = await screen.findByLabelText("payment-list")
    expect(await within(paymentList).findAllByRole("button", { name: /コンビニ/ })).toHaveLength(1)
    expect(within(paymentList).queryByText("Daily Necessities")).not.toBeInTheDocument()
  })

  test("ユーザー操作でカテゴリ未設定を選ぶと未設定の支払いを表示する", async () => {
    const requests: URL[] = []
    server.use(
      http.get("*/rest/v1/payments*", ({ request }) => {
        const url = new URL(request.url)
        requests.push(url)

        if (url.searchParams.get("category_id") === "is.null") {
          return HttpResponse.json([uncategorizedPayment])
        }

        return HttpResponse.json(initialCurrentMonthPaymentRows)
      }),
    )
    const { router, user } = renderPaymentsPageRoute("/payments?year=2025&month=6")

    await selectCategoryFilterOption(user, /^uncategorized$/i)

    await waitFor(() => {
      expect(router.state.location.search).toEqual({
        year: "2025",
        month: "6",
        category: PAYMENT_SEARCH_CATEGORY_NONE_VALUE,
      })
      expect(requests.some((url) => url.searchParams.get("category_id") === "is.null")).toBe(true)
    })

    const paymentList = await screen.findByLabelText("payment-list")
    expect(
      await within(paymentList).findByRole("button", { name: /未設定の支払い/ }),
    ).toBeInTheDocument()
  })

  test("カテゴリフィルタの空結果からフィルタを解除できる", async () => {
    const requests: URL[] = []
    server.use(
      http.get("*/rest/v1/payments*", ({ request }) => {
        const url = new URL(request.url)
        requests.push(url)

        if (url.searchParams.get("category_id") === `eq.${entertainmentCat.id}`) {
          return HttpResponse.json([])
        }

        return HttpResponse.json(initialCurrentMonthPaymentRows)
      }),
    )
    const { router, user } = renderPaymentsPageRoute("/payments?year=2025&month=6")

    await selectCategoryFilterOption(user, entertainmentCat.name)

    expect(await screen.findByText("No payments found.")).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Clear filter" }))

    await waitFor(() => {
      expect(screen.getByRole("combobox", { name: /category filter/i })).toHaveTextContent(
        "All categories",
      )
      expect(router.state.location.search).toEqual({
        year: "2025",
        month: "6",
        category: undefined,
      })
    })

    const paymentList = await screen.findByLabelText("payment-list")
    expect(await within(paymentList).findAllByRole("button", { name: /コンビニ/ })).toHaveLength(2)
  })

  test("ブラウザバックでカテゴリ条件を戻す", async () => {
    const requests: URL[] = []
    server.use(
      http.get("*/rest/v1/payments*", ({ request }) => {
        requests.push(new URL(request.url))

        return HttpResponse.json([])
      }),
    )
    const { queryClient, router, user } = renderPaymentsPageRoute("/payments?year=2025&month=6")

    await selectCategoryFilterOption(user, "Food")

    await waitFor(() => {
      expect(router.state.location.search.category).toBe("10")
      expect(lastRequest(requests)?.searchParams.get("category_id")).toBe("eq.10")
    })

    queryClient.removeQueries({
      queryKey: paymentQueryKeys.all,
      predicate: (query) => query.queryKey[5] === "all-categories",
    })

    router.history.back()

    await waitFor(() => {
      expect(screen.getByRole("combobox", { name: /category filter/i })).toHaveTextContent(
        "All categories",
      )
      expect(router.state.location.search).toEqual({
        year: "2025",
        month: "6",
      })
      expect(lastRequest(requests)?.searchParams.has("category_id")).toBe(false)
    })
  })

  test("詳細URLを直接開いて閉じると年月を維持してホームへ戻る", async () => {
    const { router, user } = renderPaymentsPageRoute(
      "/payments/details/2?year=2025&month=6&category=20",
    )

    const detailDialog = await screen.findByRole("dialog", { name: /payment details/i })
    expect(await within(detailDialog).findByText("Daily Necessities")).toBeInTheDocument()

    await user.click(within(detailDialog).getByRole("button", { name: /close payment details/i }))

    await waitFor(() => {
      expect(router.state.location.href).toBe("/?year=2025&month=6")
      expect(screen.queryByRole("dialog", { name: /payment details/i })).not.toBeInTheDocument()
    })
    expect(await screen.findByLabelText("Recent payments for June")).toBeInTheDocument()
  })

  test("支払いを作成すると一覧に追加される", async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2025-06-15T12:00:00+09:00"))

    const view = renderStory()
    vi.useRealTimers()
    const { user } = view

    const paymentList = await screen.findByLabelText("payment-list")
    expect(await within(paymentList).findAllByRole("button", { name: /コンビニ/ })).toHaveLength(2)
    await user.click(screen.getByRole("button", { name: /create payment/i }))

    const createDialog = await screen.findByRole("dialog", { name: /create payment/i })
    const categorySelect = within(createDialog).getByRole("combobox", { name: /category/i })
    await user.click(categorySelect)

    const listbox = await screen.findByRole("listbox")
    const categoryOption = await within(listbox).findByRole("option", {
      name: new RegExp(createdPaymentFormInput.categoryName, "i"),
    })
    await user.click(categoryOption)

    await user.type(
      within(createDialog).getByLabelText(/amount/i),
      String(createdPaymentFormInput.amount),
    )
    await user.type(
      within(createDialog).getByRole("combobox", { name: "Note" }),
      createdPaymentFormInput.note,
    )
    server.resetHandlers(
      ...createBookHandlers(),
      ...createPaymentHandlers({
        initialRows: [...initialPaymentRows, createdPayment],
        create: {
          response: createdPayment,
        },
      }),
      ...createCategoryHandlers({
        get: {
          paymentRows: [...initialPaymentRows, createdPayment],
        },
      }),
      ...createMonthlyBudgetHandlers({
        get: { response: { ...monthlyBudgets[2], amount: 25000 } },
      }),
    )
    await user.click(within(createDialog).getByRole("button", { name: /^create$/i }))

    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: /create payment/i })).not.toBeInTheDocument()
      expect(screen.queryByRole("progressbar")).not.toBeInTheDocument()
    })

    view.rerenderStory()

    const refreshedPaymentList = await screen.findByLabelText("payment-list")
    expect(
      await within(refreshedPaymentList).findByRole("button", {
        name: new RegExp(createdPaymentFormInput.note, "i"),
      }),
    ).toBeInTheDocument()
  }, 10000)

  test("支払いを削除すると一覧から消える", async () => {
    const view = renderStory()
    const { user } = view

    const targetPayment = payments[1]
    const targetLabel = new RegExp(
      `${targetPayment.note}.*¥${targetPayment.amount.toLocaleString("ja-JP")}`,
      "i",
    )

    const paymentList = await screen.findByLabelText("payment-list")
    const paymentButton = await within(paymentList).findByRole("button", { name: targetLabel })
    await user.click(paymentButton)

    const detailDialog = await screen.findByRole("dialog", { name: /payment details/i })
    await user.click(await within(detailDialog).findByRole("button", { name: /delete/i }))

    const deleteDialog = await screen.findByRole("dialog", { name: /delete this payment/i })
    server.resetHandlers(
      ...createBookHandlers(),
      ...createPaymentHandlers({
        initialRows: initialPaymentRows.filter((row) => row.id !== targetPayment.id),
        create: {
          response: createdPayment,
        },
        delete: {
          response: { id: targetPayment.id },
        },
      }),
      ...createCategoryHandlers(),
      ...createMonthlyBudgetHandlers({
        get: { response: { ...monthlyBudgets[2], amount: 25000 } },
      }),
    )
    await user.click(within(deleteDialog).getByRole("button", { name: /^delete$/i }))

    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: /payment details/i })).not.toBeInTheDocument()
      expect(screen.queryByRole("dialog", { name: /delete this payment/i })).not.toBeInTheDocument()
    })

    view.rerenderStory()

    await waitFor(() => {
      expect(
        within(paymentList).queryByRole("button", { name: targetLabel }),
      ).not.toBeInTheDocument()
    })
  })

  test("金額更新後に削除確認を開くと最新の金額が表示される", async () => {
    const { user } = renderStory()

    const firstPaymentButton = (await screen.findAllByRole("button", { name: /コンビニ/ }))[0]
    await user.click(firstPaymentButton)

    const detailDialog = await screen.findByRole("dialog", { name: /payment details/i })
    await user.click(await within(detailDialog).findByRole("button", { name: /edit amount/i }))

    const amountInput = within(detailDialog).getByRole("textbox", { name: /amount/i })
    await user.clear(amountInput)
    await user.type(amountInput, "2500")
    server.resetHandlers(
      ...createBookHandlers(),
      ...createPaymentHandlers({
        initialRows: initialPaymentRows.map((row) => {
          if (row.id !== payments[1].id) {
            return row
          }

          return { ...row, amount: 2500 }
        }),
        create: {
          response: createdPayment,
        },
      }),
      ...createCategoryHandlers(),
      ...createMonthlyBudgetHandlers({
        get: { response: { ...monthlyBudgets[2], amount: 25000 } },
      }),
    )
    await user.click(within(detailDialog).getByRole("button", { name: /save amount/i }))

    await waitFor(() => {
      expect(within(detailDialog).getByText(/¥2,500/)).toBeInTheDocument()
    })

    await user.click(within(detailDialog).getByRole("button", { name: /delete this payment/i }))

    const deleteDialog = await screen.findByRole("dialog", { name: /delete this payment/i })
    await waitFor(() => {
      expect(within(deleteDialog).getByText(/¥2,500/)).toBeInTheDocument()
    })
  })
})

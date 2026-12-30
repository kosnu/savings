import { composeStories } from "@storybook/react-vite"
import { createRoute } from "@tanstack/react-router"
import { HttpResponse, http } from "msw"
import { afterEach, describe, expect, test, vi } from "vite-plus/test"

import { payments } from "../../../../test/data/payments"
import { renderWithRouter } from "../../../../test/helpers/renderWithRouter"
import { createCategoryHandlers } from "../../../../test/msw/handlers/categories"
import { createPaymentHandlers } from "../../../../test/msw/handlers/payments"
import { server } from "../../../../test/msw/server"
import {
  act,
  createTestQueryClient,
  render,
  screen,
  waitFor,
  within,
} from "../../../../test/test-utils"
import { mapPaymentToRow } from "../../../../test/utils/mapPaymentToRow"
import { paymentsSearchSchema } from "../paymentsSearchSchema"
import { RecentPayments } from "../RecentPayments"
import { PaymentList } from "./PaymentList"
import * as stories from "./PaymentList.stories"

const { Default, FetchError, Loading } = composeStories(stories)

function renderStory() {
  const queryClient = createTestQueryClient()

  return render(<Default />, { queryClient })
}

function renderPaymentList(initialEntry: string) {
  return renderWithRouter(
    initialEntry,
    (root) => {
      const authenticatedRoute = createRoute({
        getParentRoute: () => root,
        id: "authenticated",
      })

      const paymentsRoute = createRoute({
        getParentRoute: () => authenticatedRoute,
        path: "/payments",
        component: () => <PaymentList bookId={1} />,
        validateSearch: paymentsSearchSchema,
      })

      const paymentDetailsRoute = createRoute({
        getParentRoute: () => paymentsRoute,
        path: "details/$paymentId",
      })

      // 画面間の履歴復帰は固定routerのStoryでは表せないため、実際の遷移元と詳細をつなぐ。
      const homeRoute = createRoute({
        getParentRoute: () => root,
        path: "/",
        component: () => <RecentPayments bookId={1} cacheScope="home-return-test" />,
        validateSearch: paymentsSearchSchema.pick({ year: true, month: true }),
      })

      return [
        homeRoute,
        authenticatedRoute.addChildren([paymentsRoute.addChildren([paymentDetailsRoute])]),
      ]
    },
    { queryClient: createTestQueryClient() },
  )
}

describe("PaymentList", () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    server.resetHandlers(...createPaymentHandlers(), ...createCategoryHandlers())
  })

  test("支払い行が button として並び、詳細内に削除導線がある", async () => {
    renderStory()

    expect(await screen.findAllByRole("button", { name: /コンビニ/ })).toHaveLength(2)
    expect(await screen.findByText("Food")).toBeInTheDocument()
    expect(await screen.findByText("Daily Necessities")).toBeInTheDocument()
  })

  test("追加取得に失敗しても明細を保持し、同じ境界から再試行できる", async () => {
    let reachEnd: (() => void) | undefined
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(callback: IntersectionObserverCallback) {
          reachEnd = () =>
            callback(
              [{ isIntersecting: true } as IntersectionObserverEntry],
              this as unknown as IntersectionObserver,
            )
        }
        observe() {}
        disconnect() {}
      },
    )
    const rows = Array.from({ length: 32 }, (_, index) => ({
      ...mapPaymentToRow(payments[0]),
      id: 32 - index,
      note: `Page item ${32 - index}`,
      category: null,
    }))
    const requests: URL[] = []
    server.use(
      http.get("*/rest/v1/payments*", ({ request }) => {
        const url = new URL(request.url)
        requests.push(url)
        if (!url.searchParams.has("or")) {
          return HttpResponse.json(rows.slice(0, 30), { headers: { "Content-Range": "0-29/32" } })
        }
        if (requests.length === 2) {
          return HttpResponse.json({ message: "Failed" }, { status: 500 })
        }
        return HttpResponse.json(rows.slice(30), { headers: { "Content-Range": "0-1/2" } })
      }),
    )
    const { user, router } = renderPaymentList("/payments?year=2025&month=6")
    const items = () => screen.getAllByRole("button", { name: /Page item / })
    await waitFor(() => expect(items()).toHaveLength(30))
    expect(requests).toHaveLength(1)
    expect(reachEnd).toBeDefined()
    act(() => reachEnd!())
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load more payments.")
    expect(items()).toHaveLength(30)
    await user.click(screen.getByRole("button", { name: "Try again" }))
    await waitFor(() => expect(items()).toHaveLength(32))
    expect(requests).toHaveLength(3)
    expect(requests[2]!.searchParams.get("or")).toBe(requests[1]!.searchParams.get("or"))

    // 別の絞り込みに移ったときは旧明細を引き継がず、戻しても先頭から取得する。
    server.use(
      http.get("*/rest/v1/payments*", ({ request }) => {
        const url = new URL(request.url)
        requests.push(url)
        if (url.searchParams.getAll("date").includes("gte.2025-05-01")) {
          return HttpResponse.json([{ ...rows[0], note: "May item", date: "2025-05-02" }], {
            headers: { "Content-Range": "0-0/1" },
          })
        }
        if (url.searchParams.get("category_id") === "eq.10") {
          return HttpResponse.json([{ ...rows[0], note: "Filtered item" }], {
            headers: { "Content-Range": "0-0/1" },
          })
        }
        return HttpResponse.json(rows.slice(0, 30), { headers: { "Content-Range": "0-29/32" } })
      }),
    )
    await router.navigate({ to: "/payments", search: (prev) => ({ ...prev, category: "10" }) })
    expect(await screen.findByRole("button", { name: /Filtered item/ })).toBeInTheDocument()
    expect(screen.queryAllByRole("button", { name: /Page item / })).toHaveLength(0)
    await router.navigate({ to: "/payments", search: (prev) => ({ ...prev, category: undefined }) })
    await waitFor(() => expect(items()).toHaveLength(30))
    expect(requests[requests.length - 1]!.searchParams.has("or")).toBe(false)
    await router.navigate({ to: "/payments", search: (prev) => ({ ...prev, month: "5" }) })
    expect(await screen.findByRole("button", { name: /May item/ })).toBeInTheDocument()
    expect(screen.queryAllByRole("button", { name: /Page item / })).toHaveLength(0)
  })

  test("未分類の支払い行はカテゴリ名を表示しない", async () => {
    const paymentRows = [
      {
        ...mapPaymentToRow(payments[0]),
        category_id: null,
      },
    ]
    server.resetHandlers(
      ...createPaymentHandlers({
        initialRows: paymentRows,
      }),
      ...createCategoryHandlers(),
    )

    renderPaymentList("/payments?year=2025&month=6")

    expect(await screen.findByRole("button", { name: /コンビニ/ })).toBeInTheDocument()
    expect(screen.queryByText("Food")).not.toBeInTheDocument()
    expect(screen.queryByText("Unknown")).not.toBeInTheDocument()
    expect(screen.queryByText("Uncategorized")).not.toBeInTheDocument()
  })

  test("キーボード操作で詳細を開いて閉じると元の行へフォーカスが戻る", async () => {
    const { user } = renderStory()

    const firstPaymentButton = (await screen.findAllByRole("button", { name: /コンビニ/ }))[0]
    firstPaymentButton.focus()
    expect(firstPaymentButton).toHaveFocus()

    await user.keyboard("{Enter}")

    const dialog = await screen.findByRole("dialog", { name: /payment details/i })
    expect(await within(dialog).findByText("Daily Necessities")).not.toHaveClass("rt-Badge")
    expect(await within(dialog).findAllByText(/Date|Category|Note|Amount/)).toHaveLength(4)
    expect(await within(dialog).findByText("Category")).toBeInTheDocument()
    expect(await within(dialog).findByRole("button", { name: /delete/i })).toBeInTheDocument()

    await user.keyboard("{Escape}")

    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: /payment details/i })).not.toBeInTheDocument()
      expect(firstPaymentButton).toHaveFocus()
    })
  })

  test("金額編集中の Escape は詳細を閉じず、次の Escape で詳細を閉じる", async () => {
    const { user } = renderStory()

    const firstPaymentButton = (await screen.findAllByRole("button", { name: /コンビニ/ }))[0]
    await user.click(firstPaymentButton)

    const dialog = await screen.findByRole("dialog", { name: /payment details/i })
    await user.click(await within(dialog).findByRole("button", { name: /edit amount/i }))

    expect(await within(dialog).findByRole("textbox", { name: /amount/i })).toBeInTheDocument()

    await user.keyboard("{Escape}")

    expect(screen.getByRole("dialog", { name: /payment details/i })).toBeInTheDocument()
    expect(within(dialog).queryByRole("textbox", { name: /amount/i })).not.toBeInTheDocument()

    await user.keyboard("{Escape}")

    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: /payment details/i })).not.toBeInTheDocument()
    })
  })

  test("削除確認をキャンセルすると詳細へ戻る", async () => {
    const { user } = renderStory()

    const firstPaymentButton = (await screen.findAllByRole("button", { name: /コンビニ/ }))[0]
    await user.click(firstPaymentButton)

    const detailDialog = await screen.findByRole("dialog", { name: /payment details/i })
    await user.click(
      await within(detailDialog).findByRole("button", { name: /delete this payment/i }),
    )

    const deleteDialog = await screen.findByRole("dialog", { name: /delete this payment/i })
    expect(
      screen.getByRole("dialog", { name: /payment details/i, hidden: true }),
    ).toBeInTheDocument()
    await user.click(within(deleteDialog).getByRole("button", { name: /cancel/i }))

    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: /delete this payment/i })).not.toBeInTheDocument()
    })

    expect(await screen.findByRole("dialog", { name: /payment details/i })).toBeInTheDocument()
  })

  test("Loading story ではスケルトンを 3 件表示する", async () => {
    render(<Loading />)

    expect(await screen.findAllByLabelText("loading-payment-item")).toHaveLength(3)
  })

  test("取得に失敗した場合はエラー状態を表示する", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    server.resetHandlers(
      ...createPaymentHandlers({
        get: { error: true },
      }),
      ...createCategoryHandlers(),
    )

    render(<FetchError />)

    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load payments.")
  })

  test("取得失敗後に検索条件が変わると一覧表示へ復帰する", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    server.resetHandlers(
      ...createPaymentHandlers({
        get: { error: true },
      }),
      ...createCategoryHandlers(),
    )
    const { router } = renderPaymentList("/payments?year=2025&month=6")

    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load payments.")

    server.resetHandlers(...createPaymentHandlers(), ...createCategoryHandlers())
    await router.navigate({
      to: "/payments",
      search: (prev) => ({ ...prev, category: "10" }),
    })

    await waitFor(() => {
      expect(screen.queryByRole("alert")).not.toBeInTheDocument()
    })
    expect(await screen.findAllByRole("button", { name: /コンビニ/ })).toHaveLength(2)
  })

  test("支払い行を開くと現在の検索条件を維持して詳細URLへ遷移する", async () => {
    server.resetHandlers(...createPaymentHandlers(), ...createCategoryHandlers())
    const { router, user } = renderPaymentList("/payments?year=2025&month=6&category=10")

    const paymentButton = (await screen.findAllByRole("button", { name: /コンビニ/ }))[0]
    await user.click(paymentButton)

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/payments/details/2")
      expect(router.state.location.search).toEqual({
        year: "2025",
        month: "6",
        category: "10",
      })
      expect("paymentId" in router.state.location.search).toBe(false)
    })
    expect(await screen.findByRole("dialog", { name: /payment details/i })).toBeInTheDocument()
  })

  test("詳細URLを直接開くと詳細を表示する", async () => {
    server.resetHandlers(...createPaymentHandlers(), ...createCategoryHandlers())

    renderPaymentList("/payments/details/2?year=2025&month=6")

    const dialog = await screen.findByRole("dialog", { name: /payment details/i })
    expect(await within(dialog).findByText("Daily Necessities")).toBeInTheDocument()
  })

  test("不正な詳細URLの支払いIDはnot foundとして表示する", async () => {
    const requests: URL[] = []
    server.resetHandlers(
      http.get("*/rest/v1/payments*", ({ request }) => {
        requests.push(new URL(request.url))

        return HttpResponse.json([])
      }),
      ...createCategoryHandlers(),
    )

    renderPaymentList("/payments/details/abc?year=2025&month=6")

    const dialog = await screen.findByRole("dialog", { name: /payment details/i })
    expect(await within(dialog).findByText("Payment not found.")).toBeInTheDocument()
    expect(requests.some((url) => url.searchParams.get("id") === "eq.0")).toBe(false)
  })

  test("詳細表示中にブラウザバックすると一覧URLに戻り詳細を閉じる", async () => {
    server.resetHandlers(...createPaymentHandlers(), ...createCategoryHandlers())
    const { router, user } = renderPaymentList("/payments?year=2025&month=6")

    const paymentButton = (await screen.findAllByRole("button", { name: /コンビニ/ }))[0]
    await user.click(paymentButton)

    await screen.findByRole("dialog", { name: /payment details/i })
    router.history.back()

    await waitFor(() => {
      expect(router.state.location.href).toBe("/payments?year=2025&month=6")
      expect(screen.queryByRole("dialog", { name: /payment details/i })).not.toBeInTheDocument()
    })
  })

  test("一覧から詳細を開いて閉じるとスクロール位置と元の行のフォーカスを維持する", async () => {
    const { user } = renderPaymentList("/payments?year=2025&month=6")
    const payment = (await screen.findAllByRole("button", { name: /コンビニ/ }))[0]
    // jsdom では scrollTo が空実装なので、ルーターと画面からのスクロールを反映する。
    vi.stubGlobal("scrollY", 300)
    vi.spyOn(window, "scrollTo").mockImplementation(
      (options?: ScrollToOptions | number, y?: number) => {
        const top = typeof options === "number" ? y : options?.top
        if (top !== undefined) vi.stubGlobal("scrollY", top)
      },
    )

    await user.click(payment)
    const dialog = await screen.findByRole("dialog", { name: /payment details/i })
    expect(window.scrollY).toBe(300)

    await user.click(within(dialog).getByRole("button", { name: /close payment details/i }))
    await waitFor(() => {
      expect(dialog).not.toBeInTheDocument()
      expect(payment).toHaveFocus()
    })
    expect(window.scrollY).toBe(300)
  })

  test("一覧から開いた詳細は閉じて履歴を進めた後も元の一覧URLへ戻る", async () => {
    server.resetHandlers(...createPaymentHandlers(), ...createCategoryHandlers())
    const { router, user } = renderPaymentList("/payments?year=2025&month=6&category=10")

    const paymentButton = (await screen.findAllByRole("button", { name: /コンビニ/ }))[0]
    await user.click(paymentButton)

    const dialog = await screen.findByRole("dialog", { name: /payment details/i })
    expect(screen.getByLabelText("payment-list")).toContainElement(paymentButton)
    await user.click(within(dialog).getByRole("button", { name: /close payment details/i }))

    await waitFor(() => {
      expect(router.state.location.href).toBe("/payments?year=2025&month=6&category=10")
      expect(router.state.location.state.__TSR_index).toBe(0)
      expect(screen.queryByRole("dialog", { name: /payment details/i })).not.toBeInTheDocument()
    })

    expect(paymentButton).toBeVisible()
    router.history.forward()
    const reopenedDialog = await screen.findByRole("dialog", { name: /payment details/i })
    await user.click(within(reopenedDialog).getByRole("button", { name: /close payment details/i }))

    await waitFor(() => {
      expect(router.state.location.href).toBe("/payments?year=2025&month=6&category=10")
      expect(router.state.location.state.__TSR_index).toBe(0)
      expect(screen.queryByRole("dialog", { name: /payment details/i })).not.toBeInTheDocument()
    })
  })

  test("詳細URLを直接開いて閉じると年月を維持してホームへ置き換える", async () => {
    server.resetHandlers(...createPaymentHandlers(), ...createCategoryHandlers())
    const { router, user } = renderPaymentList("/payments/details/2?year=2025&month=6&category=10")

    const dialog = await screen.findByRole("dialog", { name: /payment details/i })
    await user.click(within(dialog).getByRole("button", { name: /close payment details/i }))

    await waitFor(() => {
      expect(router.state.location.href).toBe("/?year=2025&month=6")
      expect(router.state.location.state.__TSR_index).toBe(0)
      expect(screen.queryByRole("dialog", { name: /payment details/i })).not.toBeInTheDocument()
    })
    expect(await screen.findByLabelText("Recent payments for June")).toBeInTheDocument()
  })

  test("URL searchの登録済みカテゴリIDを一覧取得条件に反映する", async () => {
    const requestCapture: { url: URL | null } = { url: null }
    server.resetHandlers(
      http.get("*/rest/v1/payments*", ({ request }) => {
        requestCapture.url = new URL(request.url)

        return HttpResponse.json([])
      }),
      ...createCategoryHandlers(),
    )

    renderPaymentList("/payments?year=2025&month=6&category=10")

    await waitFor(() => {
      expect(requestCapture.url?.searchParams.get("category_id")).toBe("eq.10")
    })
  })

  test("URL searchのカテゴリ未設定を一覧取得条件に反映する", async () => {
    const requestCapture: { url: URL | null } = { url: null }
    server.resetHandlers(
      http.get("*/rest/v1/payments*", ({ request }) => {
        requestCapture.url = new URL(request.url)

        return HttpResponse.json([])
      }),
      ...createCategoryHandlers(),
    )

    renderPaymentList("/payments?year=2025&month=6&category=none")

    await waitFor(() => {
      expect(requestCapture.url?.searchParams.get("category_id")).toBe("is.null")
    })
  })

  test("支払いが0件の場合はカテゴリ取得完了を待たずに空状態を表示する", async () => {
    const categoriesRequest = vi.fn()
    server.resetHandlers(
      http.get("*/rest/v1/payments*", () => HttpResponse.json([])),
      http.get("*/rest/v1/categories*", () => {
        categoriesRequest()

        return HttpResponse.json([])
      }),
    )

    renderPaymentList("/payments?year=2025&month=6&category=10")

    expect(await screen.findByText("No payments found.")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Clear filter" })).toBeInTheDocument()
    expect(categoriesRequest).not.toHaveBeenCalled()
  })

  test("カテゴリ条件なしで支払いが0件の場合はフィルタ解除導線を表示しない", async () => {
    server.resetHandlers(
      http.get("*/rest/v1/payments*", () => HttpResponse.json([])),
      ...createCategoryHandlers(),
    )

    renderPaymentList("/payments?year=2025&month=6")

    expect(await screen.findByText("No payments found.")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Clear filter" })).not.toBeInTheDocument()
  })

  test.each(["0", "-1", "1.2", "abc"])(
    "URL searchの不正カテゴリ %s は一覧取得条件に反映しない",
    async (category) => {
      const requestCapture: { url: URL | null } = { url: null }
      server.resetHandlers(
        http.get("*/rest/v1/payments*", ({ request }) => {
          requestCapture.url = new URL(request.url)

          return HttpResponse.json([])
        }),
        ...createCategoryHandlers(),
      )

      renderPaymentList(`/payments?year=2025&month=6&category=${category}`)

      await waitFor(() => {
        expect(requestCapture.url).not.toBeNull()
        expect(requestCapture.url?.searchParams.has("category_id")).toBe(false)
      })
    },
  )
})

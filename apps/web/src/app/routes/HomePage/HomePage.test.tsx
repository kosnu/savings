import { composeStories } from "@storybook/react-vite"
import type { AuthChangeEvent, Session } from "@supabase/supabase-js"
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router"
import { HttpResponse, delay, http } from "msw"
import { useState } from "react"
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test"

import * as accountLanguage from "../../../i18n/accountLanguage"
import { getSupabaseClient } from "../../../lib/supabase"
import * as authenticatedUser from "../../../providers/supabase/ensureAuthenticatedUser"
import {
  SupabaseSessionContext,
  SupabaseSessionProvider,
} from "../../../providers/supabase/SupabaseSessionProvider"
import { payments } from "../../../test/data/payments"
import { mockSession } from "../../../test/data/supabaseSession"
import { createAccountDeletionHandlers } from "../../../test/msw/handlers/accountDeletion"
import { createBookHandlers } from "../../../test/msw/handlers/books"
import { createCategoryHandlers } from "../../../test/msw/handlers/categories"
import { createMonthlyBudgetHandlers } from "../../../test/msw/handlers/monthlyBudgets"
import { createPaymentHandlers } from "../../../test/msw/handlers/payments"
import { server } from "../../../test/msw/server"
import {
  act,
  cleanup,
  createTestQueryClient,
  render,
  screen,
  waitFor,
  within,
} from "../../../test/test-utils"
import { createDeferred } from "../../../test/utils/createDeferred"
import { mapPaymentToRow } from "../../../test/utils/mapPaymentToRow"
import { router as appRouter } from "../../routes"
import * as stories from "./HomePage.stories"

const {
  Default,
  Empty,
  Loading,
  Error: ErrorStory,
  Unauthenticated,
  RestoringSession,
} = composeStories(stories)

function resetHandlers() {
  server.resetHandlers(
    ...createAccountDeletionHandlers(),
    ...createBookHandlers(),
    ...createPaymentHandlers(),
    ...createCategoryHandlers(),
    ...createMonthlyBudgetHandlers(),
  )
}

function renderAuthenticatedHome() {
  const session = mockSession()
  const auth = getSupabaseClient().auth
  let callback: ((event: AuthChangeEvent, session: Session | null) => void) | undefined
  vi.spyOn(auth, "getSession").mockResolvedValue({ data: { session }, error: null })
  vi.spyOn(auth, "getUser").mockResolvedValue({ data: { user: session.user }, error: null })
  vi.spyOn(auth, "onAuthStateChange").mockImplementation((nextCallback) => {
    callback = nextCallback
    return {
      data: {
        subscription: { id: "home-auth-test", callback: nextCallback, unsubscribe: vi.fn() },
      },
    }
  })
  vi.spyOn(authenticatedUser, "ensureAuthenticatedUser").mockResolvedValue(undefined)
  vi.spyOn(accountLanguage, "loadAccountLanguage").mockResolvedValue("en")
  const queryClient = createTestQueryClient()
  render(
    <SupabaseSessionProvider>
      <Default />
    </SupabaseSessionProvider>,
    { queryClient },
  )
  return {
    queryClient,
    emitSession: (event: AuthChangeEvent, nextSession: Session) => {
      act(() => {
        if (!callback) throw new Error("Auth callback has not been registered.")
        callback(event, nextSession)
      })
    },
  }
}

describe("HomePage", () => {
  beforeEach(resetHandlers)
  afterEach(() => {
    // 時計を戻すと月次集計のキャッシュが期限切れになり、再取得が次のテストに漏れるため先にアンマウントする。
    cleanup()
    vi.useRealTimers()
    vi.restoreAllMocks()
    server.resetHandlers()
  })

  test.each([
    ...[
      ["/?year=2025&month=6", "2025", "6"],
      ["/?year=2022&month=1", "2022", "1"],
      ["/?year=2032&month=12", "2032", "12"],
      ["/", "2026", "10"],
      ["/?year=2025", "2025", "10"],
      ["/?month=6", "2026", "6"],
      ["/?year=foo&month=1", "2026", "10"],
      ["/?year=2026&month=foo", "2026", "10"],
      ["/?year=2026&month=0", "2026", "10"],
      ["/?year=2026&month=13", "2026", "10"],
      ["/?year=2026&month=1.5", "2026", "10"],
      ["/?year=&month=1", "2026", "10"],
      ["/?year=2021&month=12", "2026", "10"],
      ["/?year=2033&month=1", "2026", "10"],
    ].map(([entry, year, month]) => ({ entry, year, month, currentYear: 2026, currentMonth: 10 })),
    ...[
      {
        currentYear: 2021,
        currentMonth: 12,
        year: "2022",
        month: "1",
        partialYear: "2022",
        partialMonth: "1",
      },
      {
        currentYear: 2022,
        currentMonth: 1,
        year: "2022",
        month: "1",
        partialYear: "2022",
        partialMonth: "6",
      },
      {
        currentYear: 2032,
        currentMonth: 12,
        year: "2032",
        month: "12",
        partialYear: "2032",
        partialMonth: "6",
      },
      {
        currentYear: 2033,
        currentMonth: 1,
        year: "2032",
        month: "12",
        partialYear: "2032",
        partialMonth: "12",
      },
    ].flatMap(({ currentYear, currentMonth, year, month, partialYear, partialMonth }) =>
      [
        { entry: "/", year, month },
        { entry: "/?year=foo&month=1", year, month },
        { entry: "/?year=2025&month=6", year: "2025", month: "6" },
        { entry: "/?year=2025", year: "2025", month: String(currentMonth) },
        { entry: "/?month=6", year: partialYear, month: partialMonth },
      ].map((value) => ({ ...value, currentYear, currentMonth })),
    ),
  ])(
    "URLの検証と初期化 $entry（現在月 $currentYear-$currentMonth）は月表示と集計条件を一致させる",
    async ({ entry, year, month, currentYear, currentMonth }) => {
      vi.useFakeTimers({ toFake: ["Date"] })
      vi.setSystemTime(new Date(currentYear, currentMonth - 1, 15, 12))
      const requestedMonths: string[] = []
      server.use(
        http.post("*/rest/v1/rpc/get_monthly_total_amount", async ({ request }) => {
          const body = (await request.json()) as { p_month: string }
          requestedMonths.push(body.p_month)
          return HttpResponse.json(5000)
        }),
      )
      // URLの検証と初期化を含む経路を確認するため、本番のroute treeを使う。
      const router = createRouter({
        routeTree: appRouter.options.routeTree,
        history: createMemoryHistory({ initialEntries: [entry] }),
        parseSearch: appRouter.options.parseSearch,
        stringifySearch: appRouter.options.stringifySearch,
        context: { authStatus: "authenticated", supabaseSession: mockSession() },
      })
      render(<RouterProvider router={router} />)

      await waitFor(() => {
        expect(screen.getByLabelText("Total spending")).toHaveTextContent("¥5,000")
      })
      const expectedMonth = new Intl.DateTimeFormat("en", {
        year: "numeric",
        month: "long",
      }).format(new Date(Number(year), Number(month) - 1, 1))
      expect(screen.getByRole("button", { name: expectedMonth })).toBeInTheDocument()
      expect(router.state.location.search).toMatchObject({ year, month })
      const url = new URL(router.state.location.href, "https://example.com")
      expect(url.searchParams.get("year")).toBe(year)
      expect(url.searchParams.get("month")).toBe(month)
      expect(requestedMonths.length).toBeGreaterThan(0)
      expect(requestedMonths.every((value) => value === `${year}-${month.padStart(2, "0")}`)).toBe(
        true,
      )
      expect(
        screen.queryByRole("button", { name: "Select year and month" }),
      ).not.toBeInTheDocument()
      expect(screen.queryByRole("alert")).not.toBeInTheDocument()
    },
  )

  test("選択月の支払いを新しい順で最大5件表示し、月を切り替えられる", async () => {
    const requests: URL[] = []
    const julyResponse = createDeferred<void>()
    const rows = [
      "2025-06-01",
      "2025-06-12",
      "2025-06-30",
      "2025-06-08",
      "2025-06-13",
      "2025-06-20",
      "2025-07-01",
    ].map((date, index) => ({
      ...mapPaymentToRow(payments[0]),
      id: index + 1,
      note: `支払い${index + 1}`,
      date,
    }))
    server.use(
      http.get("*/rest/v1/payments", async ({ request }) => {
        const url = new URL(request.url)
        if (url.searchParams.get("limit") !== "5") return
        requests.push(url)
        if (url.searchParams.getAll("date").includes("gte.2025-07-01")) await julyResponse.promise
      }),
      ...createPaymentHandlers({ initialRows: rows }),
    )
    const { user } = render(<Default />)

    const recent = await screen.findByLabelText("Recent payments for June")
    expect(screen.getByRole("heading", { name: "Recent payments for June" })).toBeVisible()
    await within(recent).findByText("支払い3")
    expect(
      within(recent)
        .getAllByRole("button")
        .map((row) => row.textContent?.match(/支払い\d/)?.[0]),
    ).toEqual(["支払い3", "支払い6", "支払い5", "支払い2", "支払い4"])
    expect(await screen.findByLabelText("Total spending")).toBeInTheDocument()
    expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument()
    expect(screen.queryByRole("combobox", { name: /category filter/i })).not.toBeInTheDocument()
    const header = screen.getByRole("banner")
    expect(within(header).getByRole("button", { name: /create payment/i })).toBeEnabled()
    expect(within(header).queryByRole("button", { name: "Theme toggle" })).not.toBeInTheDocument()

    const next = () => screen.getByRole("button", { name: /next month/i })
    const previous = () => screen.getByRole("button", { name: /previous month/i })
    await user.click(next())
    const july = await screen.findByLabelText("Recent payments for July")
    expect(within(july).getAllByLabelText("loading-payment-item")).toHaveLength(5)
    expect(screen.queryByText("支払い3")).not.toBeInTheDocument()

    await user.click(previous())
    expect(await screen.findByText("支払い3")).toBeVisible()
    expect(screen.queryByText("支払い7")).not.toBeInTheDocument()
    await user.click(next())
    julyResponse.resolve()
    expect(await screen.findByText("支払い7")).toBeVisible()
    expect(
      within(screen.getByLabelText("Recent payments for July")).getAllByRole("button"),
    ).toHaveLength(1)

    await user.click(next())
    expect(await screen.findByRole("heading", { name: "Recent payments for August" })).toBeVisible()
    expect(
      await screen.findByText("No payments for August. Use “Create payment” to record one."),
    ).toBeVisible()
    expect(screen.queryByText("支払い7")).not.toBeInTheDocument()

    expect(requests.map((request) => request.searchParams.getAll("date"))).toEqual(
      expect.arrayContaining([
        ["gte.2025-06-01", "lte.2025-06-30"],
        ["gte.2025-07-01", "lte.2025-07-31"],
        ["gte.2025-08-01", "lte.2025-08-31"],
      ]),
    )
    for (const request of requests) {
      expect(request.searchParams.get("book_id")).toBe("eq.1")
      expect(request.searchParams.get("limit")).toBe("5")
      expect(request.searchParams.get("order")).toBe("date.desc,id.desc")
      expect(request.searchParams.has("category_id")).toBe(false)
    }
  })

  test("5件未満なら存在する件数だけ表示する", async () => {
    render(<Default />)
    const recent = await screen.findByLabelText("Recent payments for June")
    await waitFor(() => {
      expect(within(recent).getAllByRole("button")).toHaveLength(2)
    })
    expect(within(recent).getByText("Jun 2, 2025")).toBeInTheDocument()
    expect(within(recent).queryByText("Apr 1, 2025")).not.toBeInTheDocument()
  })

  test("ヘッダーの作成操作はホームだけに表示し、他画面の右側は空にする", async () => {
    const { user } = render(<Default />)
    expect(await screen.findByRole("button", { name: "Create payment" })).toBeEnabled()
    const header = screen.getByRole("banner")

    await user.click(within(header).getByRole("button", { name: "Menu button" }))
    await user.click(screen.getByRole("link", { name: "Navigate to Payments page" }))
    expect(await screen.findByRole("heading", { name: "Payments", level: 1 })).toBeInTheDocument()
    let otherHeader = screen.getByRole("banner")
    expect(within(otherHeader).getAllByRole("button")).toHaveLength(1)
    expect(
      within(otherHeader).queryByRole("button", { name: "Create payment" }),
    ).not.toBeInTheDocument()
    expect(
      within(otherHeader).queryByRole("button", { name: "Theme toggle" }),
    ).not.toBeInTheDocument()

    await user.click(within(otherHeader).getByRole("button", { name: "Menu button" }))
    await user.click(screen.getByRole("link", { name: "Navigate to Settings page" }))
    expect(await screen.findByRole("heading", { name: "Settings", level: 1 })).toBeInTheDocument()
    otherHeader = screen.getByRole("banner")
    expect(within(otherHeader).getAllByRole("button")).toHaveLength(1)

    await user.click(within(otherHeader).getByRole("link", { name: "Burneto — Home" }))
    expect(
      await screen.findByRole("button", {
        name: "Create payment",
      }),
    ).toBeEnabled()
  })

  test.each(["loading", "error"] as const)(
    "選択月の支払い欄が%sでも月次・カテゴリ別集計を表示する",
    async (state) => {
      vi.spyOn(console, "error").mockImplementation(() => {})
      server.use(
        http.get("*/rest/v1/payments", async ({ request }) => {
          if (new URL(request.url).searchParams.get("limit") !== "5") return
          if (state === "loading") await delay("infinite")
          return HttpResponse.json({ message: "failed" }, { status: 500 })
        }),
      )
      render(<Default />)
      await waitFor(() => {
        expect(screen.getByLabelText("Total spending")).toHaveTextContent("¥5,000")
      })
      expect(
        await screen.findByRole("progressbar", { name: "Food budget progress" }),
      ).toHaveAttribute("aria-valuenow", "1000")
      expect(await screen.findByRole("figure", { name: "Cumulative spending" })).toBeInTheDocument()
      if (state === "loading") {
        expect(screen.getAllByLabelText("loading-payment-item")).toHaveLength(5)
      } else {
        expect(await screen.findByRole("alert")).toHaveTextContent("Could not load payments.")
      }
      expect(
        screen.queryByText("No payments for June. Use “Create payment” to record one."),
      ).not.toBeInTheDocument()
      expect(screen.getByRole("button", { name: /create payment/i })).toBeEnabled()
    },
  )

  test("支払いがない場合は0円の集計と空状態を表示する", async () => {
    server.resetHandlers(
      ...createAccountDeletionHandlers(),
      ...createBookHandlers(),
      ...createPaymentHandlers({ initialRows: [] }),
      ...createCategoryHandlers({ get: { paymentRows: [] } }),
      ...createMonthlyBudgetHandlers(),
    )
    render(<Empty />)
    expect(
      await screen.findByText("No payments for June. Use “Create payment” to record one."),
    ).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /create payment/i })).toBeEnabled()
    const total = await screen.findByLabelText("Total spending")
    expect(total).toHaveTextContent("¥0")
  })

  test("Book取得中は支払いAPIを呼ばず、追加を表示しない", async () => {
    let requests = 0
    server.resetHandlers(...createBookHandlers({ durationOrMode: "infinite" }))
    server.use(
      http.get("*/rest/v1/payments", () => {
        requests += 1
        return HttpResponse.json([])
      }),
    )
    render(<Loading />)
    expect(await screen.findByRole("link", { name: "Burneto — Home" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /create payment/i })).not.toBeInTheDocument()
    expect(requests).toBe(0)
  })

  test("Book取得失敗を空状態と区別する", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    server.resetHandlers(...createBookHandlers({ error: true }))
    render(<ErrorStory />)
    expect(await screen.findByRole("alert")).toHaveTextContent("Failed")
    expect(
      screen.queryByText("No payments for June. Use “Create payment” to record one."),
    ).not.toBeInTheDocument()
  })

  test("Book取得失敗後に同じ認証ユーザーのまま再試行してトップへ復帰できる", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    server.resetHandlers(...createBookHandlers({ error: true }))
    const { user } = render(<ErrorStory />)
    expect(await screen.findByRole("alert")).toHaveTextContent("Failed")
    resetHandlers()
    await user.click(screen.getByRole("button", { name: "Try again" }))
    await waitFor(() => {
      expect(screen.getByLabelText("Total spending")).toHaveTextContent("¥5,000")
    })
    expect(await screen.findByLabelText("Recent payments for June")).toBeInTheDocument()
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })

  test("Book取得失敗後に認証ユーザーが変わるとトップの表示を復帰する", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    server.resetHandlers(...createBookHandlers({ error: true }))
    function Scenario() {
      const [session, setSession] = useState(mockSession())
      return (
        <SupabaseSessionContext
          value={{ session, status: "authenticated", startAccountDeletion: () => undefined }}
        >
          <Default />
          <button
            onClick={() => setSession({ ...session, user: { ...session.user, id: "new-user" } })}
          >
            Change user
          </button>
        </SupabaseSessionContext>
      )
    }
    const { user } = render(<Scenario />)
    expect(await screen.findByRole("alert")).toHaveTextContent("Failed")
    resetHandlers()
    await user.click(screen.getByRole("button", { name: "Change user" }))
    expect(await screen.findByLabelText("Recent payments for June")).toBeInTheDocument()
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })

  test("正常取得した集計cacheがあっても別ユーザーへ切り替えると旧データを表示しない", async () => {
    let total = 5000
    let requests = 0
    server.use(
      http.post("*/rest/v1/rpc/get_monthly_total_amount", async () => {
        requests += 1
        await delay(50)
        return HttpResponse.json(total)
      }),
    )
    const { emitSession } = renderAuthenticatedHome()
    await waitFor(() => {
      expect(screen.getByLabelText("Total spending")).toHaveTextContent("¥5,000")
    })
    expect(
      await screen.findByRole("progressbar", { name: "Food budget progress" }),
    ).toHaveAttribute("aria-valuenow", "1000")
    const initialRequests = requests
    total = 500
    server.use(
      ...createCategoryHandlers({
        get: {
          response: [
            {
              id: 10,
              book_id: 1,
              name: "New category",
              emoji: null,
              created_at: "2025-01-01",
              updated_at: "2025-01-01",
            },
          ],
          paymentRows: [],
        },
      }),
    )
    const session = mockSession()
    emitSession("SIGNED_IN", { ...session, user: { ...session.user, id: "new-user" } })
    expect(screen.queryByText("¥5,000")).not.toBeInTheDocument()
    expect(
      screen.queryByRole("progressbar", { name: "Food budget progress" }),
    ).not.toBeInTheDocument()
    await waitFor(() => {
      expect(screen.getByLabelText("Total spending")).toHaveTextContent("¥500")
    })
    expect(await screen.findByText("New category")).toBeInTheDocument()
    expect(
      screen.queryByRole("progressbar", { name: "Food budget progress" }),
    ).not.toBeInTheDocument()
    expect(requests).toBeGreaterThan(initialRequests)
  })

  test("同じユーザーのトークン更新では正常取得したcacheを維持する", async () => {
    let requests = 0
    server.use(
      http.post("*/rest/v1/rpc/get_monthly_total_amount", () => {
        requests += 1
        return HttpResponse.json(5000)
      }),
    )
    const { queryClient, emitSession } = renderAuthenticatedHome()
    await waitFor(() => {
      expect(screen.getByLabelText("Total spending")).toHaveTextContent("¥5,000")
    })
    await screen.findByRole("progressbar", { name: "Food budget progress" })
    const clear = vi.spyOn(queryClient, "clear")
    const initialRequests = requests
    emitSession("TOKEN_REFRESHED", { ...mockSession(), access_token: "refreshed-token" })
    await waitFor(() => expect(accountLanguage.loadAccountLanguage).toHaveBeenCalledTimes(2))
    expect(screen.getByLabelText("Total spending")).toHaveTextContent("¥5,000")
    expect(clear).not.toHaveBeenCalled()
    expect(requests).toBe(initialRequests)
  })

  test("未認証時には紹介画面を表示する", async () => {
    render(<Unauthenticated />)
    expect(await screen.findByText(/Burneto is a budgeting app/)).toBeInTheDocument()
    expect(screen.queryByLabelText("Recent payments for June")).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Create payment" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Theme toggle" })).not.toBeInTheDocument()
  })

  test("セッション復元中は紹介画面も支払いも表示しない", async () => {
    render(<RestoringSession />)
    expect(await screen.findByRole("link", { name: "Burneto — Home" })).toBeInTheDocument()
    expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument()
    expect(screen.queryByLabelText("Recent payments for June")).not.toBeInTheDocument()
  })

  test.each(["閉じるボタン", "Escape", "ブラウザバック"])(
    "支払い詳細の読み込みから%sで閉じるまで同じ年月のホームを維持する",
    async (closeMethod) => {
      const response = createDeferred()
      server.use(
        http.get("*/rest/v1/payments", async ({ request }) => {
          if (new URL(request.url).searchParams.has("id")) await response.promise
        }),
      )
      // 一覧への一時的な遷移と履歴上の詳細URLも確認するため、本番のroute treeを使う。
      const home = "/?year=2025&month=6"
      const router = createRouter({
        routeTree: appRouter.options.routeTree,
        history: createMemoryHistory({ initialEntries: [home] }),
        parseSearch: appRouter.options.parseSearch,
        stringifySearch: appRouter.options.stringifySearch,
        context: { authStatus: "authenticated", supabaseSession: mockSession() },
      })
      const paths: string[] = []
      router.subscribe("onBeforeNavigate", ({ toLocation }) => paths.push(toLocation.pathname))
      const { user } = render(<RouterProvider router={router} />)
      const recent = await screen.findByLabelText("Recent payments for June")
      const payment = await within(recent).findByRole("button", { name: /Jun 2, 2025/ })
      const total = await screen.findByLabelText("Total spending")
      await user.click(payment)
      const dialog = await screen.findByRole("dialog", { name: /payment details/i })
      expect(await within(dialog).findByLabelText("loading payment details")).toBeVisible()
      expect(total).toBeVisible()
      expect(screen.queryByLabelText("payment-list")).not.toBeInTheDocument()
      response.resolve()

      expect(await within(dialog).findByText("¥1,000")).toBeVisible()
      expect(router.history.location.href).toBe("/payments/details/1?year=2025&month=6")
      expect(total).toBeVisible()
      expect(recent).toContainElement(payment)
      expect(screen.queryByLabelText("payment-list")).not.toBeInTheDocument()

      if (closeMethod === "ブラウザバック") {
        router.history.back()
      } else if (closeMethod === "Escape") {
        await user.keyboard("{Escape}")
      } else {
        await user.click(within(dialog).getByRole("button", { name: /close payment details/i }))
      }

      await waitFor(() => expect(dialog).not.toBeInTheDocument())
      expect(router.history.location.href).toBe(home)
      expect(router.history.canGoBack()).toBe(false)
      expect(new Set(paths)).toEqual(new Set(["/"]))
      expect(screen.getByRole("button", { name: "June 2025" })).toBeVisible()
      expect(payment).toBeVisible()

      if (closeMethod === "ブラウザバック") {
        router.history.forward()
        const reopened = await screen.findByRole("dialog", { name: /payment details/i })
        expect(await within(reopened).findByText("¥1,000")).toBeVisible()
        expect(total).toBeVisible()
      }
    },
  )

  test("ホームで支払いを編集・削除すると明細と月次集計が更新される", async () => {
    server.use(...createPaymentHandlers({ update: { persistFor: { id: 1, book_id: 1 } } }))
    const { user } = render(<Default />)
    const recent = await screen.findByLabelText("Recent payments for June")
    await user.click(await within(recent).findByRole("button", { name: /Jun 2, 2025/ }))
    const details = within(await screen.findByRole("dialog", { name: /payment details/i }))
    await user.click(await details.findByRole("button", { name: /edit amount/i }))
    const amount = details.getByRole("textbox", { name: /amount/i })
    await user.clear(amount)
    await user.type(amount, "2500")
    await user.click(details.getByRole("button", { name: /save amount/i }))
    expect(await details.findByText("¥2,500")).toBeVisible()
    expect(await within(recent).findByText("¥2,500")).toBeVisible()
    await waitFor(() => expect(screen.getByLabelText("Total spending")).toHaveTextContent("¥6,500"))

    await user.click(details.getByRole("button", { name: /delete this payment/i }))
    const confirmation = await screen.findByRole("dialog", { name: /delete this payment/i })
    server.use(
      ...createPaymentHandlers({
        initialRows: [mapPaymentToRow(payments[1])],
        delete: { response: { id: 1 } },
      }),
    )
    await user.click(within(confirmation).getByRole("button", { name: /^delete$/i }))
    await waitFor(() => {
      expect(confirmation).not.toBeInTheDocument()
      expect(screen.queryByRole("dialog", { name: /payment details/i })).not.toBeInTheDocument()
    })
    expect(screen.getByRole("button", { name: "June 2025" })).toBeVisible()
    expect(within(recent).queryByText("¥2,500")).not.toBeInTheDocument()
    expect(within(recent).getByText("¥4,000")).toBeVisible()
    expect(screen.getByLabelText("Total spending")).toHaveTextContent("¥4,000")
  })

  test("空状態から追加すると案内が消え、選択月の支払い欄と月次集計が再取得される", async () => {
    const created = {
      ...mapPaymentToRow(payments[0]),
      id: 999,
      date: "2025-06-15",
      note: "追加した支払い",
      amount: 1080,
    }
    server.resetHandlers(
      ...createAccountDeletionHandlers(),
      ...createBookHandlers(),
      ...createPaymentHandlers({ initialRows: [], create: { response: created } }),
      ...createCategoryHandlers({ get: { paymentRows: [] } }),
      ...createMonthlyBudgetHandlers(),
    )
    const { user } = render(<Default />)
    const recent = await screen.findByLabelText("Recent payments for June")
    expect(
      await within(recent).findByText("No payments for June. Use “Create payment” to record one."),
    ).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: /create payment/i }))
    const dialog = await screen.findByRole("dialog", { name: /create payment/i })
    await user.type(within(dialog).getByLabelText(/amount/i), "1080")
    server.resetHandlers(
      ...createAccountDeletionHandlers(),
      ...createBookHandlers(),
      ...createPaymentHandlers({
        initialRows: [created],
        create: { response: created },
      }),
      ...createCategoryHandlers({
        get: { paymentRows: [created] },
      }),
      ...createMonthlyBudgetHandlers(),
    )
    await user.click(within(dialog).getByRole("button", { name: /^create$/i }))
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: /create payment/i })).not.toBeInTheDocument()
    })
    expect(await within(recent).findByText("追加した支払い")).toBeInTheDocument()
    expect(
      within(recent).queryByText("No payments for June. Use “Create payment” to record one."),
    ).not.toBeInTheDocument()
    await waitFor(() => {
      expect(screen.getByLabelText("Total spending")).toHaveTextContent("¥1,080")
    })
    await waitFor(() => {
      expect(screen.getByRole("figure", { name: "Cumulative spending" })).toHaveTextContent(
        "¥1,080",
      )
    })
  })
})

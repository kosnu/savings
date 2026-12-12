import type { Session } from "@supabase/supabase-js"
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router"
import { useEffect } from "react"
import { describe, expect, test, vi } from "vite-plus/test"

import authentication from "../../../../../docs/harness/contracts/account/authentication.json"
import type { AuthStatus } from "../../providers/supabase/SupabaseSessionProvider"
import { ThemeProvider } from "../../providers/theme/ThemeProvider"
import { mockSession } from "../../test/data/supabaseSession"
import { render, screen, waitFor } from "../../test/test-utils"
import { router as appRouter } from "../routes"

vi.mock("../../lib/supabase", () => ({
  getSupabaseClient: () => ({
    auth: {
      signOut: vi.fn(async () => ({ error: null })),
    },
  }),
}))

vi.mock("./HomePage", () => ({ HomePage: () => <div>Home</div> }))
vi.mock("./AuthPage", () => ({ AuthPage: () => <div>Auth</div> }))
vi.mock("./PaymentsPage", () => ({ PaymentsPage: () => <div>Payments</div> }))

// 認証状態の復元タイミングを検証するため、Storyではなく本番のroute treeを使う。
function createRedirectTestRouter(initialEntry: string) {
  return createRouter({
    routeTree: appRouter.options.routeTree,
    history: createMemoryHistory({ initialEntries: [initialEntry] }),
    parseSearch: appRouter.options.parseSearch,
    stringifySearch: appRouter.options.stringifySearch,
    context: { authStatus: "loading", supabaseSession: null },
  })
}

function TestRouterProvider({
  router,
  session,
  authStatus,
}: {
  router: ReturnType<typeof createRedirectTestRouter>
  session: Session | null
  authStatus: AuthStatus
}) {
  useEffect(() => {
    void router.invalidate()
  }, [router, authStatus, session])

  return (
    <ThemeProvider>
      <RouterProvider router={router} context={{ supabaseSession: session, authStatus }} />
    </ThemeProvider>
  )
}

function renderWithSession(
  router: ReturnType<typeof createRedirectTestRouter>,
  state: { session: Session | null; authStatus: AuthStatus },
) {
  return render(
    <TestRouterProvider router={router} session={state.session} authStatus={state.authStatus} />,
    { withProviders: false },
  )
}

describe("route auth redirects", () => {
  test.each(authentication.examples)("$name", async ({ given, then }) => {
    const router = createRedirectTestRouter(given.path)
    const view = renderWithSession(router, { session: null, authStatus: "loading" })

    view.rerender(
      <TestRouterProvider
        router={router}
        session={given.authenticated ? mockSession() : null}
        authStatus={given.authenticated ? "authenticated" : "unauthenticated"}
      />,
    )

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(then.path)
      if (then.hasMonth) {
        expect(router.state.location.search).toMatchObject({
          year: expect.any(String),
          month: expect.any(String),
        })
      } else {
        expect(router.state.location.searchStr).toBe("")
      }
    })
  })

  test.each(["/?year=2026&month=10", "/?year=2026&month=10&categoryId=category-a&query=coffee"])(
    "ホームでログアウトすると検索パラメータをすべて除去する: %s",
    async (initialEntry) => {
      const router = createRedirectTestRouter(initialEntry)
      const view = renderWithSession(router, {
        session: mockSession(),
        authStatus: "authenticated",
      })

      expect(await screen.findByText("Home")).toBeInTheDocument()
      expect(router.state.location.search).toMatchObject({ year: "2026", month: "10" })

      view.rerender(
        <TestRouterProvider router={router} session={null} authStatus="unauthenticated" />,
      )

      await waitFor(() => {
        expect(router.state.location.pathname).toBe("/")
        expect(router.state.location.searchStr).toBe("")
        expect(screen.getByText("Home")).toBeInTheDocument()
      })
    },
  )

  test("認証状態の復元中はホームの検索パラメータを保持する", async () => {
    const router = createRedirectTestRouter("/?year=2026&month=10")
    renderWithSession(router, { session: null, authStatus: "loading" })

    expect(await screen.findByText("Home")).toBeInTheDocument()
    expect(router.state.location.search).toMatchObject({ year: "2026", month: "10" })
  })
})

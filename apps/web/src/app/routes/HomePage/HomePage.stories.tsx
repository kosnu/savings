import type { Meta, StoryObj } from "@storybook/react-vite"
import { createRoute } from "@tanstack/react-router"
import { expect, userEvent, waitFor, within } from "storybook/test"

import { Button } from "../../../components/buttons/ActionButton"
import { paymentsSearchSchema } from "../../../features/payments"
import { AppearanceSettings } from "../../../features/preferences"
import { i18next } from "../../../i18n"
import { useSnackbar } from "../../../providers/snackbar/SnackbarProvider"
import { SupabaseSessionContext } from "../../../providers/supabase/SupabaseSessionProvider"
import { monthlyBudgets } from "../../../test/data/monthlyBudgets"
import { createStoryRouter } from "../../../test/helpers/routerDecorator"
import { storyViewport } from "../../../test/helpers/storyViewport"
import { createBookHandlers } from "../../../test/msw/handlers/books"
import { createCategoryHandlers } from "../../../test/msw/handlers/categories"
import { createMonthlyBudgetHandlers } from "../../../test/msw/handlers/monthlyBudgets"
import { createPaymentHandlers } from "../../../test/msw/handlers/payments"
import { AppLayout } from "../../AppLayout"
import { PaymentsPage } from "../PaymentsPage"
import { SettingsOverview } from "../SettingsOverview"
import { SettingsPage } from "../SettingsPage"
import { HomePage } from "./HomePage"

const meta = {
  title: "Pages/HomePage",
  component: HomePage,
  tags: ["browser-test"],
  decorators: [
    createStoryRouter("/?year=2025&month=6", (root, Story) => {
      const home = createRoute({
        getParentRoute: () => root,
        path: "/",
        component: Story,
        validateSearch: paymentsSearchSchema.pick({ year: true, month: true }),
      })
      const authenticated = createRoute({
        getParentRoute: () => root,
        id: "authenticated",
        component: AppLayout,
      })
      const payments = createRoute({
        getParentRoute: () => authenticated,
        path: "/payments",
        component: PaymentsPage,
        validateSearch: paymentsSearchSchema,
      })
      const details = createRoute({ getParentRoute: () => payments, path: "details/$paymentId" })
      const settings = createRoute({
        getParentRoute: () => authenticated,
        path: "/settings",
        component: SettingsPage,
      })
      const overview = createRoute({
        getParentRoute: () => settings,
        path: "/",
        component: SettingsOverview,
      })
      const appearance = createRoute({
        getParentRoute: () => settings,
        path: "appearance",
        component: AppearanceSettings,
      })
      return [
        home,
        authenticated.addChildren([
          payments.addChildren([details]),
          settings.addChildren([overview, appearance]),
        ]),
      ]
    }),
  ],
  parameters: {
    layout: "fullscreen",
    mockingDate: new Date(2025, 5, 15),
    msw: {
      handlers: [
        ...createBookHandlers(),
        ...createPaymentHandlers(),
        ...createCategoryHandlers(),
        ...createMonthlyBudgetHandlers({
          get: { response: { ...monthlyBudgets[2], amount: 25000 } },
        }),
      ],
    },
  },
} satisfies Meta<typeof HomePage>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const { t } = i18next
    const canvas = within(canvasElement)
    await expect(canvas.queryByRole("heading", { level: 1 })).not.toBeInTheDocument()
    const total = await canvas.findByLabelText(t("payments.total.label"))
    const summaryRegion = canvas.getByRole("region", { name: t("summary.monthlyOverview") })
    await expect(summaryRegion).toContainElement(total)
    await expect(summaryRegion).not.toHaveTextContent(t("summary.monthlyOverview"))
    const summary = within(summaryRegion)
    const graph = await summary.findByRole("figure", { name: t("summary.spendingChart.title") })
    await expect(total).toBeVisible()
    await expect(graph).toBeVisible()
    const recent = await canvas.findByLabelText(
      t("payments.recent", { targetDate: new Date(2025, 5, 1) }),
    )
    const category = await canvas.findByRole("progressbar", {
      name: t("summary.categoryBudgetProgress", { category: "Food" }),
    })
    expect(total.compareDocumentPosition(graph) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(graph.compareDocumentPosition(category) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(category.compareDocumentPosition(recent) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    await expect(await within(recent).findAllByRole("button")).toHaveLength(2)
    await expect(canvas.queryByText(/^(Across all dates|全期間)$/)).not.toBeInTheDocument()
    await expect(canvas.getByRole("button", { name: t("payments.create.trigger") })).toBeVisible()
    await expect(
      canvas.queryByRole("combobox", { name: t("payments.category.filter") }),
    ).not.toBeInTheDocument()

    await userEvent.click(summary.getByRole("button", { name: t("date.previousMonth") }))
    await expect(await summary.findByText(t("summary.spendingChart.past"))).toBeVisible()
    const may = new Date(2025, 4, 1)
    await expect(
      await canvas.findByRole("heading", {
        name: t("payments.recent", { targetDate: may }),
      }),
    ).toBeVisible()
    await expect(
      await canvas.findByText(t("payments.recent.empty", { targetDate: may })),
    ).toBeVisible()
    expect(
      canvas.queryByLabelText(t("payments.recent", { targetDate: new Date(2025, 5, 1) })),
    ).not.toBeInTheDocument()
  },
}

export const PaymentDetails: Story = {
  play: async ({ canvas, canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body)
    const total = await canvas.findByLabelText("Total spending")
    const payment = await canvas.findByRole("button", { name: /Jun 2, 2025/ })
    payment.focus()
    await userEvent.keyboard("{Enter}")
    const dialog = await body.findByRole("dialog", { name: /payment details/i })
    await expect(await within(dialog).findByText("¥1,000")).toBeVisible()
    await expect(total).toBeVisible()
    await expect(canvas.queryByLabelText("payment-list")).not.toBeInTheDocument()
    await userEvent.keyboard("{Escape}")
    await waitFor(() => {
      expect(dialog).not.toBeInTheDocument()
      expect(payment).toHaveFocus()
    })
  },
}

export const Empty: Story = {
  parameters: {
    msw: {
      handlers: [
        ...createBookHandlers(),
        ...createPaymentHandlers({ initialRows: [] }),
        ...createCategoryHandlers({ get: { paymentRows: [] } }),
        ...createMonthlyBudgetHandlers({ get: { response: null } }),
      ],
    },
  },
  play: async ({ canvasElement }) => {
    const { t } = i18next
    const canvas = within(canvasElement)
    await expect(
      await canvas.findByText(t("payments.recent.empty", { targetDate: new Date(2025, 5, 1) })),
    ).toBeVisible()
    await expect(canvas.getByRole("button", { name: t("payments.create.trigger") })).toBeEnabled()
    await expect(
      await canvas.findByRole("figure", { name: t("summary.spendingChart.title") }),
    ).toBeVisible()
    const total = within(canvas.getByLabelText(t("payments.total.label")))
    await expect(await total.findByText(t("common.notSet"))).toBeVisible()
    await expect(total.getByRole("link", { name: t("budgets.openSettings") })).toHaveAttribute(
      "href",
      "/settings/book",
    )

    await userEvent.click(canvas.getByRole("button", { name: t("date.previousMonth") }))
    await expect(await canvas.findByText(t("summary.spendingChart.past"))).toBeVisible()
    await expect(await total.findByText(t("common.notSet"))).toBeVisible()
    await expect(
      total.queryByRole("link", { name: t("budgets.openSettings") }),
    ).not.toBeInTheDocument()
  },
}
export const Loading: Story = {
  tags: ["visual-test"],
  play: async ({ canvas }) => {
    await canvas.findByTestId("home-loading")
  },
  parameters: {
    msw: {
      handlers: [
        ...createBookHandlers({ durationOrMode: "infinite" }),
        ...createPaymentHandlers(),
        ...createCategoryHandlers(),
        ...createMonthlyBudgetHandlers(),
      ],
    },
  },
}
export const Error: Story = {
  parameters: {
    msw: {
      handlers: [
        ...createBookHandlers({ error: true }),
        ...createPaymentHandlers(),
        ...createCategoryHandlers(),
        ...createMonthlyBudgetHandlers(),
      ],
    },
  },
  play: async ({ canvasElement }) => {
    await expect(
      await within(canvasElement).findByRole("alert", {}, { timeout: 5000 }),
    ).toHaveTextContent(i18next.t("common.failed"))
  },
}
export const Unauthenticated: Story = {
  decorators: [
    (Story) => (
      <SupabaseSessionContext value={{ status: "unauthenticated", session: null }}>
        <Story />
      </SupabaseSessionContext>
    ),
  ],
}
export const RestoringSession: Story = {
  decorators: [
    (Story) => (
      <SupabaseSessionContext value={{ status: "loading", session: null }}>
        <Story />
      </SupabaseSessionContext>
    ),
  ],
}

export const LoadingToPayments: Story = {
  parameters: {
    msw: {
      handlers: [
        ...createBookHandlers({ durationOrMode: 500 }),
        ...createPaymentHandlers(),
        ...createCategoryHandlers(),
        ...createMonthlyBudgetHandlers(),
      ],
    },
  },
  play: async ({ canvas }) => {
    await canvas.findByTestId("home-loading")
    expect(canvas.queryByRole("button", { name: i18next.t("payments.create.trigger") })).toBeNull()
    await canvas.findByRole("button", { name: i18next.t("payments.create.trigger") })
    await canvas.findByRole("figure")
    await canvas.findAllByRole("button", { name: /コンビニ/ })
    expect(canvas.queryByTestId("home-loading")).toBeNull()
  },
}

const waitForHome: NonNullable<Story["play"]> = async ({ canvas }) => {
  await canvas.findByRole("figure", {}, { timeout: 5000 })
  await within(canvas.getByLabelText(i18next.t("payments.total.label"))).findByText("¥25,000")
  await canvas.findByRole("progressbar", {
    name: i18next.t("summary.categoryBudgetProgress", { category: "Food" }),
  })
  await canvas.findAllByRole("button", { name: /コンビニ/ })
}

function loadingLayout(width: number, height: number): Story {
  const viewport = storyViewport(width, height)
  return {
    ...viewport,
    parameters: {
      ...viewport.parameters,
      msw: {
        handlers: [
          ...createBookHandlers({ durationOrMode: 700 }),
          ...createPaymentHandlers(),
          ...createCategoryHandlers(),
          ...createMonthlyBudgetHandlers({
            get: { response: { ...monthlyBudgets[2], amount: 25000 } },
          }),
        ],
      },
    },
    play: async (context) => {
      const { canvas } = context
      const chart = i18next.t("summary.spendingChart.title")
      const recent = i18next.t("payments.recent", { targetDate: new Date(2025, 5, 1) })
      const chartTop = () => canvas.getByRole("region", { name: chart }).getBoundingClientRect().top
      const recentTop = () =>
        canvas.getByRole("heading", { level: 2, name: recent }).getBoundingClientRect().top
      const expectSectionSpacing = (state: string) => {
        const summary = canvas.getByRole("region", {
          name: i18next.t("summary.monthlyOverview"),
        })
        const payments = canvas.getByTestId("home-recent-section")
        const spacing =
          payments.getBoundingClientRect().top - summary.getBoundingClientRect().bottom

        // DOM座標のサブピクセル誤差だけを許容する。
        expect(
          [12, 16].some((allowed) => Math.abs(spacing - allowed) < 0.1),
          `${state}: section gap ${spacing}px (expected 12px or 16px)`,
        ).toBe(true)
      }
      await canvas.findByTestId("home-loading")
      expectSectionSpacing("Loading")
      const loadingChartTop = chartTop()
      const loadingRecentTop = recentTop()
      await waitForHome(context)
      expectSectionSpacing("Loaded")
      // 集計の折り返しや展開ボタンの有無による縦の差は、最大1行分まで許容する。
      expect(Math.abs(chartTop() - loadingChartTop)).toBeLessThanOrEqual(24)
      expect(Math.abs(recentTop() - loadingRecentTop)).toBeLessThanOrEqual(32)
    },
  }
}

export const MobileLoadingLayout: Story = { ...loadingLayout(320, 568), tags: ["dimension-test"] }
export const DesktopLoadingLayout: Story = { ...loadingLayout(1280, 900), tags: ["dimension-test"] }

export const DesktopLayout: Story = {
  ...storyViewport(1280, 900),
  tags: ["!browser-test", "visual-test"],
  play: waitForHome,
}

export const CollapsedSidebar: Story = {
  ...DesktopLayout,
  tags: ["!browser-test", "visual-test"],
  play: async (context) => {
    await waitForHome(context)
    await userEvent.click(
      context.canvas.getByRole("button", { name: i18next.t("header.closeSidebar") }),
    )
    await context.canvas.findByRole("button", { name: i18next.t("header.openSidebar") })
  },
}

export const MobileLayout: Story = {
  ...storyViewport(320, 568),
  tags: ["!browser-test", "visual-test"],
  play: waitForHome,
}

export const ScrolledNotification: Story = {
  ...MobileLayout,
  tags: ["!browser-test", "visual-test"],
  beforeEach: () => {
    const previous = localStorage.getItem("theme")
    localStorage.setItem("theme", "dark")
    return () => {
      if (previous === null) localStorage.removeItem("theme")
      else localStorage.setItem("theme", previous)
    }
  },
  render: () => {
    const { openSnackbar } = useSnackbar()
    return (
      <>
        <Button onClick={() => openSnackbar("info", "Payment notification", 30000)}>
          Show notification
        </Button>
        <HomePage />
      </>
    )
  },
  play: async (context) => {
    await waitForHome(context)
    await userEvent.click(context.canvas.getByRole("button", { name: "Show notification" }))
    await within(document.body).findByText("Payment notification")
    window.scrollTo(0, document.documentElement.scrollHeight)
    await waitFor(async () => expect(window.scrollY).toBeGreaterThan(0))
  },
}

function headerActionStory(mobile: boolean): Story {
  return {
    parameters: {
      msw: {
        handlers: [
          ...createBookHandlers(),
          ...createPaymentHandlers({ persistCreatedRows: true }),
          ...createCategoryHandlers(),
          ...createMonthlyBudgetHandlers({
            get: { response: { ...monthlyBudgets[2], amount: 25000 } },
          }),
        ],
      },
      ...storyViewport(mobile ? 320 : 1280, mobile ? 568 : 900).parameters,
    },
    globals: { viewport: { value: "fixed" } },
    play: async ({ canvasElement }) => {
      const { t } = i18next
      const canvas = within(canvasElement)
      const body = within(canvasElement.ownerDocument.body)
      const create = await canvas.findByRole("button", { name: t("payments.create.trigger") })
      const header = canvas.getByRole("banner")
      const navigateFromSidebar = async (linkName: string) => {
        if (mobile) await userEvent.click(canvas.getByRole("button", { name: t("header.menu") }))
        const navigation = await body.findByRole("navigation", { name: t("navigation.main") })
        await userEvent.click(within(navigation).getByRole("link", { name: linkName }))
        if (mobile) {
          expect(body.queryByRole("navigation", { name: t("navigation.main") })).toBeNull()
        }
      }

      if (mobile) {
        expect(body.queryByRole("navigation", { name: t("navigation.main") })).toBeNull()
        expect(within(header).getByRole("button", { name: t("header.menu") })).toBeVisible()
      } else {
        expect(within(header).queryByRole("button", { name: t("header.menu") })).toBeNull()
        const sidebar = canvas.getByRole("complementary")
        const navigation = within(sidebar).getByRole("navigation", { name: t("navigation.main") })
        const homeLink = within(navigation).getByRole("link", { name: t("navigation.homeAria") })
        expect(homeLink).toHaveAttribute("aria-current", "page")
        await userEvent.click(
          within(header).getByRole("button", { name: t("header.closeSidebar") }),
        )
        expect(navigation).toBeVisible()
        expect(within(header).getByRole("button", { name: t("header.openSidebar") })).toHaveFocus()
        await userEvent.keyboard("{Enter}")
        expect(canvas.getByRole("complementary")).toBeVisible()
      }
      expect(
        within(header).queryByRole("button", { name: /^(Theme toggle|テーマ切り替え)$/ }),
      ).not.toBeInTheDocument()
      const recent = await canvas.findByLabelText(
        t("payments.recent", { targetDate: new Date(2025, 5, 1) }),
      )
      await within(recent).findAllByRole("button")
      await userEvent.click(create)
      const dialog = await body.findByRole("dialog", { name: t("payments.create.title") })
      await within(dialog).findByLabelText(t("amount.label"), { exact: false })
      await userEvent.keyboard("{Escape}")
      await waitFor(async () => expect(body.queryByRole("dialog")).not.toBeInTheDocument())
      await expect(create).toHaveFocus()

      await userEvent.click(create)
      const reopened = await body.findByRole("dialog", { name: t("payments.create.title") })
      await userEvent.type(
        within(reopened).getByLabelText(t("amount.label"), { exact: false }),
        "1080",
      )
      await userEvent.type(
        within(reopened).getByRole("combobox", { name: t("payments.note.label") }),
        "Header payment",
      )
      await userEvent.click(within(reopened).getByRole("button", { name: t("common.create") }))
      await waitFor(async () => expect(body.queryByRole("dialog")).not.toBeInTheDocument())
      await expect(await within(recent).findByText("Header payment")).toBeVisible()

      await navigateFromSidebar(t("navigation.paymentsAria"))
      await canvas.findByRole("heading", { name: t("navigation.payments"), level: 1 })
      if (mobile) {
        const paymentsHeader = canvas.getByRole("banner")
        expect(within(paymentsHeader).getAllByRole("button")).toHaveLength(1)
        expect(within(paymentsHeader).getByRole("button", { name: t("header.menu") })).toBeVisible()
      } else {
        expect(
          within(canvas.getByRole("banner")).getByRole("button", {
            name: t("header.closeSidebar"),
          }),
        ).toBeVisible()
        expect(canvas.getByRole("link", { name: t("navigation.paymentsAria") })).toHaveAttribute(
          "aria-current",
          "page",
        )
      }

      await navigateFromSidebar(t("navigation.settingsAria"))
      await canvas.findByRole("heading", { name: t("settings.title"), level: 1 })
      await userEvent.click(
        within(canvas.getByRole("navigation", { name: t("settings.sections") })).getByRole("link", {
          name: t("navigation.appearance"),
        }),
      )
      expect(await canvas.findByRole("combobox", { name: t("theme.label") })).toBeVisible()

      if (mobile) {
        await userEvent.click(
          canvas.getByRole("link", { name: t("header.logo", { appName: t("app.name") }) }),
        )
      } else {
        expect(canvas.getByRole("link", { name: t("navigation.settingsAria") })).toHaveAttribute(
          "aria-current",
          "page",
        )
        await navigateFromSidebar(t("navigation.homeAria"))
      }
      expect(
        await canvas.findByRole("button", {
          name: t("payments.create.trigger"),
        }),
      ).toBeEnabled()
    },
  }
}

export const DesktopHeaderCreatePayment = headerActionStory(false)
export const MobileHeaderCreatePayment = headerActionStory(true)

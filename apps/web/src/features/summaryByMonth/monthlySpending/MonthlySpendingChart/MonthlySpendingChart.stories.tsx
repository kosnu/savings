import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, within } from "storybook/test"

import { i18next } from "../../../../i18n"
import { monthlyBudgets } from "../../../../test/data/monthlyBudgets"
import { createStoryRouter, paymentsRouteBuilder } from "../../../../test/helpers/routerDecorator"
import { createMonthlyBudgetHandlers } from "../../../../test/msw/handlers/monthlyBudgets"
import { createPaymentHandlers } from "../../../../test/msw/handlers/payments"
import { MonthSelector } from "../../MonthSelector"
import { MonthlySpendingChart } from "./MonthlySpendingChart"

const meta = {
  title: "Features/SummaryByMonth/MonthlySpendingChart",
  component: MonthlySpendingChart,
  tags: ["visual-test"],
  async afterEach({ tags }) {
    if (!import.meta.env.VITE_STORYBOOK_VISUAL_BROWSER || !tags.includes("visual-test")) return
    // 既存の基準画像が含む前月ボタンのホバー状態を明示する。
    const { page } = await import("vitest/browser")
    await page.getByRole("button", { name: "Previous month" }).hover()
  },
  args: { bookId: 1 },
  decorators: [
    (Story) => (
      <>
        <MonthSelector />
        <Story />
      </>
    ),
    createStoryRouter("/payments?year=2025&month=6", paymentsRouteBuilder),
  ],
  parameters: {
    mockingDate: new Date(2025, 5, 15),
    msw: {
      handlers: [
        ...createPaymentHandlers(),
        ...createMonthlyBudgetHandlers({
          get: { response: { ...monthlyBudgets[2], amount: 15000 } },
        }),
      ],
    },
  },
} satisfies Meta<typeof MonthlySpendingChart>

export default meta
type Story = StoryObj<typeof meta>
export const Default: Story = {
  play: async ({ canvas }) => {
    await canvas.findByRole("figure")
  },
}

export const Loading: Story = {
  args: { loading: true },
  play: async ({ canvas }) => {
    await canvas.findByLabelText("Loading spending chart")
  },
}

export const FetchError: Story = {
  parameters: {
    msw: {
      handlers: [
        ...createPaymentHandlers({ get: { error: true } }),
        ...createMonthlyBudgetHandlers(),
      ],
    },
  },
  play: async ({ canvas }) => {
    await canvas.findByRole("alert", {}, { timeout: 5000 })
  },
}

export const MotionPreference: Story = {
  tags: ["!visual-test", "browser-test"],
  play: async ({ canvas }) => {
    const graph = await canvas.findByRole("figure")
    const plot = within(graph).getByLabelText(i18next.t("summary.spendingChart.graphLabel"))
    const bars = plot.querySelectorAll("rect")
    expect(bars.length).toBeGreaterThan(1)
    const allowsMotion = window.matchMedia("(prefers-reduced-motion: no-preference)").matches
    for (const bar of [bars[0], bars[bars.length - 1]]) {
      expect(parseFloat(getComputedStyle(bar).animationDuration) > 0).toBe(allowsMotion)
    }
  },
}

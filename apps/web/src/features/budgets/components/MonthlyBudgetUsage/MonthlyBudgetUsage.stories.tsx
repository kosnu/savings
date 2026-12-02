import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, within } from "storybook/test"

import { monthlyBudgets } from "../../../../test/data/monthlyBudgets"
import { createMonthlyBudgetHandlers } from "../../../../test/msw/handlers/monthlyBudgets"
import { MonthlyBudgetUsage } from "./MonthlyBudgetUsage"

const targetDate = new Date(2025, 2, 1)
const monthlyBudget = { ...monthlyBudgets[2], amount: 30000 }

const meta = {
  title: "Features/Budgets/Components/MonthlyBudgetUsage",
  component: MonthlyBudgetUsage,
  tags: ["visual-test"],
  parameters: {
    msw: {
      handlers: createMonthlyBudgetHandlers({
        get: { response: monthlyBudget },
      }),
    },
  },
  args: {
    targetDate,
    totalExpenditures: 10000,
    totalExpendituresError: null,
    totalExpendituresLoading: false,
  },
} satisfies Meta<typeof MonthlyBudgetUsage>

export default meta
type Story = StoryObj<typeof meta>

export const Remaining: Story = {
  play: async ({ canvas }) => {
    await canvas.findByRole("progressbar")
  },
}

export const Over: Story = {
  play: async ({ canvas }) => {
    await canvas.findByRole("progressbar")
  },
  args: {
    totalExpenditures: 45000,
  },
}

export const NoBudget: Story = {
  play: async ({ canvas }) => {
    await canvas.findByText("Not set")
  },
  parameters: {
    msw: {
      handlers: createMonthlyBudgetHandlers({
        get: { response: null },
      }),
    },
  },
}

export const FetchError: Story = {
  play: async ({ canvas }) => {
    await canvas.findByRole("status", {}, { timeout: 5000 })
  },
  parameters: {
    msw: {
      handlers: createMonthlyBudgetHandlers({
        get: { error: true },
      }),
    },
  },
}

export const Loading: Story = {
  args: {
    totalExpenditures: null,
    totalExpendituresLoading: true,
  },
}

export const BudgetLoading: Story = {
  play: async ({ canvasElement }) => {
    await expect(
      await within(canvasElement).findByTestId("budget-difference-skeleton"),
    ).toBeVisible()
  },
  parameters: {
    msw: { handlers: createMonthlyBudgetHandlers({ get: { durationOrMode: "infinite" } }) },
  },
}

export const SpendingError: Story = {
  // 支出を取得できない場合、このコンポーネントは null を返す。
  tags: ["!visual-test"],
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByText(/¥|Failed/)).not.toBeInTheDocument()
  },
  args: { totalExpenditures: null, totalExpendituresError: new Error("Failed to load spending.") },
}

import type { Meta, StoryObj } from "@storybook/react-vite"
import { QueryClientProvider } from "@tanstack/react-query"

import { createQueryClient } from "../../../../lib/queryClient"
import { ThemeProvider } from "../../../../providers/theme/ThemeProvider"
import { monthlyBudgets } from "../../../../test/data/monthlyBudgets"
import { createMonthlyBudgetHandlers } from "../../../../test/msw/handlers/monthlyBudgets"
import { LatestMonthlyBudget } from "./LatestMonthlyBudget"

const meta = {
  title: "Features/Budgets/LatestMonthlyBudget",
  component: LatestMonthlyBudget,
  tags: ["visual-test"],
  parameters: {
    msw: {
      handlers: [
        ...createMonthlyBudgetHandlers({
          get: { response: monthlyBudgets[3] },
        }),
      ],
    },
  },
  decorators: (Story) => {
    const queryClient = createQueryClient()

    return (
      <ThemeProvider>
        <QueryClientProvider client={queryClient}>
          <Story />
        </QueryClientProvider>
      </ThemeProvider>
    )
  },
} satisfies Meta<typeof LatestMonthlyBudget>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  play: async ({ canvas }) => {
    await canvas.findByText("¥75,000")
  },
}

export const Empty: Story = {
  play: async ({ canvas }) => {
    await canvas.findByRole("button", { name: "Create budget" })
  },
  parameters: {
    msw: {
      handlers: [
        ...createMonthlyBudgetHandlers({
          get: { response: null },
        }),
      ],
    },
  },
}

export const OutOfRange: Story = {
  parameters: {
    mockingDate: new Date(2033, 0, 1),
  },
}

export const Loading: Story = {
  play: async ({ canvas }) => {
    await canvas.findByLabelText("loading latest monthly budget")
  },
  parameters: {
    msw: {
      handlers: [
        ...createMonthlyBudgetHandlers({
          get: { response: null, durationOrMode: "infinite" },
        }),
      ],
    },
  },
}

export const FetchError: Story = {
  play: async ({ canvas }) => {
    await canvas.findByRole("alert", {}, { timeout: 5000 })
  },
  parameters: {
    msw: {
      handlers: [
        ...createMonthlyBudgetHandlers({
          get: { error: true },
        }),
      ],
    },
  },
}

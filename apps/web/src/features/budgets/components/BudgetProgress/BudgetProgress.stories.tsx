import type { Meta, StoryObj } from "@storybook/react-vite"

import { BudgetProgress } from "./BudgetProgress"

const meta = {
  title: "Features/Budgets/Components/BudgetProgress",
  component: BudgetProgress,
  tags: ["visual-test"],
  args: {
    amount: 10000,
    ariaLabel: "Monthly total budget progress",
    budget: 30000,
    difference: "¥20,000 left",
  },
} satisfies Meta<typeof BudgetProgress>

export default meta
type Story = StoryObj<typeof meta>

export const Remaining: Story = {}
export const Over: Story = { args: { amount: 45000, difference: "¥15,000 over" } }

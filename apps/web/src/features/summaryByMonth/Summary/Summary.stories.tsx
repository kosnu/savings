import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, userEvent, waitFor } from "storybook/test"

import { Container } from "../../../components/layout/Layout"
import { monthlyBudgets } from "../../../test/data/monthlyBudgets"
import { createStoryRouter, paymentsRouteBuilder } from "../../../test/helpers/routerDecorator"
import { storyViewport } from "../../../test/helpers/storyViewport"
import { createCategoryHandlers } from "../../../test/msw/handlers/categories"
import { createMonthlyBudgetHandlers } from "../../../test/msw/handlers/monthlyBudgets"
import { createPaymentHandlers } from "../../../test/msw/handlers/payments"
import type { CategoryRow } from "../../../types/category"
import type { PaymentRow } from "../../../types/payment"
import { MonthlySpendingChart } from "../monthlySpending/MonthlySpendingChart"
import { Summary } from "./Summary"

const meta = {
  title: "Features/SummaryByMonth/Summary",
  component: Summary,
  tags: ["visual-test"],
  parameters: {
    layout: "centered",
    msw: {
      handlers: [
        ...createPaymentHandlers(),
        ...createCategoryHandlers(),
        ...createMonthlyBudgetHandlers({
          get: { response: { ...monthlyBudgets[2], amount: 25000 } },
        }),
      ],
    },
  },
  argTypes: {},
  args: {},
  decorators: [
    createStoryRouter("/payments?year=2025&month=06", paymentsRouteBuilder),
    (Story) => (
      <Container size="4">
        <Story />
      </Container>
    ),
  ],
} satisfies Meta<typeof Summary>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  play: async ({ canvas }) => {
    await canvas.findByText("¥25,000")
    await canvas.findByText("Food")
  },
  args: {},
}

export const Loading: Story = {
  play: async ({ canvas }) => {
    await canvas.findByLabelText("loading category totals")
  },
  parameters: {
    msw: {
      handlers: [
        ...createPaymentHandlers({
          getMonthlyTotalAmount: { durationOrMode: "infinite" },
        }),
        ...createCategoryHandlers({
          get: { durationOrMode: "infinite" },
        }),
        ...createMonthlyBudgetHandlers({
          get: { durationOrMode: "infinite" },
        }),
      ],
    },
  },
}

export const InitialLoading: Story = {
  args: { loading: true, reserveSpace: true },
}

export const Error: Story = {
  play: async ({ canvas }) => {
    await waitFor(async () => expect(canvas.getAllByText("Failed")).toHaveLength(2), {
      timeout: 5000,
    })
  },
  parameters: {
    msw: {
      handlers: [
        ...createPaymentHandlers({
          getMonthlyTotalAmount: { error: true },
        }),
        ...createCategoryHandlers({
          get: { error: true },
        }),
        ...createMonthlyBudgetHandlers({
          get: { error: true },
        }),
      ],
    },
  },
}

export const WithChart: Story = {
  play: async (context) => {
    await Default.play?.(context)
    await context.canvas.findByRole("figure")
  },
  args: { chart: <MonthlySpendingChart bookId={1} /> },
  parameters: { mockingDate: new Date(2025, 5, 15) },
}

const largeAmountCategoryRows: CategoryRow[] = [
  {
    id: 60,
    book_id: 1,
    name: "Large amount",
    emoji: null,
    created_at: "2025-01-01T00:00:00.000Z",
    updated_at: "2025-01-01T00:00:00.000Z",
  },
]

const largeAmountPaymentRows: PaymentRow[] = [
  {
    id: 60,
    book_id: 1,
    category_id: 60,
    amount: 9_000_000_000_000,
    date: "2025-06-06",
    note: "Large amount",
    created_at: "2025-06-06T00:00:00.000Z",
    updated_at: "2025-06-06T00:00:00.000Z",
  },
]

const narrow = storyViewport(320, 568)
export const NarrowLargeAmounts: Story = {
  ...narrow,
  parameters: {
    ...narrow.parameters,
    msw: {
      handlers: [
        ...createCategoryHandlers({
          get: {
            response: largeAmountCategoryRows,
            paymentRows: largeAmountPaymentRows,
            budgetRows: [{ category_id: 60, status: "amount", amount: 1 }],
          },
        }),
        ...createPaymentHandlers({ initialRows: largeAmountPaymentRows }),
        ...createMonthlyBudgetHandlers(),
      ],
    },
  },
  play: async ({ canvas }) => {
    await canvas.findByText("¥8,999,999,999,999 over")
    await canvas.findByRole("progressbar", { name: "Monthly total budget progress" })
  },
}

export const ExpandedCategories: Story = {
  ...narrow,
  parameters: {
    ...narrow.parameters,
    msw: {
      handlers: [
        ...createPaymentHandlers(),
        ...createMonthlyBudgetHandlers(),
        ...createCategoryHandlers({
          get: {
            response: Array.from({ length: 5 }, (_, index) => ({
              ...largeAmountCategoryRows[0],
              id: 10 + index,
              name: `長いカテゴリ名で折り返しを確認する ${index + 1}`,
            })),
          },
        }),
      ],
    },
  },
  play: async ({ canvas }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Show more category totals" }))
    const toggle = await canvas.findByRole("button", { name: "Show less category totals" })
    toggle.scrollIntoView({ block: "end", behavior: "instant" })
  },
}

import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, userEvent, waitFor, within } from "storybook/test"

import { monthlyBudgets } from "../../../test/data/monthlyBudgets"
import { payments } from "../../../test/data/payments"
import { createStoryRouter, paymentsRouteBuilder } from "../../../test/helpers/routerDecorator"
import { createBookHandlers } from "../../../test/msw/handlers/books"
import { createCategoryHandlers } from "../../../test/msw/handlers/categories"
import { createMonthlyBudgetHandlers } from "../../../test/msw/handlers/monthlyBudgets"
import { createPaymentHandlers } from "../../../test/msw/handlers/payments"
import { mapPaymentToRow } from "../../../test/utils/mapPaymentToRow"
import { AppLayout } from "../../AppLayout"
import { PaymentsPage } from "./PaymentsPage"

const paymentRows = payments.map(mapPaymentToRow)

function createPageHandlers(initialRows = paymentRows) {
  return [
    ...createBookHandlers(),
    ...createPaymentHandlers({ initialRows }),
    ...createCategoryHandlers(),
    ...createMonthlyBudgetHandlers({
      get: { response: { ...monthlyBudgets[2], amount: 25000 } },
    }),
  ]
}

const meta = {
  title: "Pages/PaymentsPage",
  component: PaymentsPage,
  parameters: {
    mockingDate: new Date(2025, 5, 15),
    msw: {
      handlers: createPageHandlers(),
    },
  },
  tags: ["browser-test"],
  argTypes: {},
  args: {},
} satisfies Meta<typeof PaymentsPage>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  args: {},
  decorators: [createStoryRouter("/payments?year=2025&month=6", paymentsRouteBuilder)],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    const createPayment = await canvas.findByRole("button", { name: /create payment/i })
    await expect(createPayment).toBeEnabled()
    await expect(createPayment.querySelector("svg")).toHaveAttribute("aria-hidden", "true")

    await expect(canvas.getByRole("heading", { level: 1, name: "Payments" })).toBeInTheDocument()
    await expect(canvas.getAllByRole("heading", { level: 1 })).toHaveLength(1)

    expect(await canvas.findAllByText("コンビニ")).toHaveLength(2)
    expect(await canvas.findAllByRole("button", { name: /コンビニ/ })).toHaveLength(2)
    expect(canvas.queryByText("スーパー")).not.toBeInTheDocument()
    const paymentList = await canvas.findByLabelText("payment-list")
    expect(await within(paymentList).findByText("Jun 2, 2025")).toBeInTheDocument()
    expect(await within(paymentList).findByText("Jun 3, 2025")).toBeInTheDocument()
    expect(await within(paymentList).findByText("¥1,000")).toBeInTheDocument()
    expect(await within(paymentList).findByText("¥4,000")).toBeInTheDocument()
    expect(canvas.queryByRole("progressbar")).not.toBeInTheDocument()
  },
}

export const OpenDetails: Story = {
  args: {},
  decorators: [createStoryRouter("/payments/details/2?year=2025&month=6", paymentsRouteBuilder)],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const body = within(canvasElement.ownerDocument.body)
    await canvas.findByText("Jun 3, 2025")
    const paymentList = await canvas.findByLabelText("payment-list")
    expect(await within(paymentList).findByText("Daily Necessities")).toBeInTheDocument()

    const detailDialog = await body.findByRole("dialog", {
      name: /payment details/i,
    })
    expect(await within(detailDialog).findByText("¥4,000")).toBeVisible()
  },
}

export const StickyHeader: Story = {
  decorators: [createStoryRouter("/payments?year=2025&month=6", paymentsRouteBuilder)],
  render: () => (
    <AppLayout>
      <PaymentsPage />
    </AppLayout>
  ),
  parameters: {
    msw: {
      handlers: createPageHandlers(
        Array.from({ length: 30 }, (_, index) => ({
          ...paymentRows[0],
          id: index + 1,
          note: `Payment #${index + 1}`,
        })),
      ),
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const body = within(canvasElement.ownerDocument.body)
    const header = await canvas.findByRole("banner")
    const payment = await canvas.findByRole("button", { name: /Payment #25\b/ })
    expect(
      within(header).queryByRole("button", { name: /create payment/i }),
    ).not.toBeInTheDocument()

    window.scrollTo(0, 300)
    await waitFor(() => {
      expect(window.scrollY).toBeGreaterThan(0)
    })

    await userEvent.click(payment)
    const dialog = await body.findByRole("dialog", { name: /payment details/i })
    await userEvent.click(within(dialog).getByRole("button", { name: /close payment details/i }))
    await waitFor(() => {
      expect(body.queryByRole("dialog", { name: /payment details/i })).not.toBeInTheDocument()
    })
    expect(window.scrollY).toBeGreaterThan(0)
    const menu = within(header).getByRole("button", {
      name: /menu button|hide sidebar|show sidebar/i,
    })
    const wasExpanded = menu.getAttribute("aria-expanded") === "true"
    await userEvent.click(menu)
    expect(menu).toHaveAttribute("aria-expanded", String(!wasExpanded))
  },
}

export const ScrolledLayout: Story = {
  ...StickyHeader,
  tags: ["!browser-test", "visual-test"],
  play: async ({ canvas }) => {
    await canvas.findByRole("button", { name: /Payment #25\b/ }, { timeout: 5000 })
    window.scrollTo(0, 300)
    await waitFor(async () => expect(window.scrollY).toBe(300))
  },
}

export const FilterPayments: Story = {
  decorators: [createStoryRouter("/payments?year=2025&month=6", paymentsRouteBuilder)],
  play: async ({ canvas }) => {
    const body = within(document.body)
    const filters = within(await canvas.findByLabelText("Search filters"))
    const year = filters.getByRole("combobox", { name: "Year" })
    const month = filters.getByRole("combobox", { name: "Month" })
    const category = filters.getByRole("combobox", { name: "Category filter" })
    await userEvent.click(month)
    await userEvent.click(await body.findByRole("option", { name: "April" }))
    await expect(await canvas.findByRole("button", { name: /スーパー/ })).toBeInTheDocument()
    await userEvent.click(category)
    await userEvent.click(await body.findByRole("option", { name: "Food" }))
    await userEvent.click(year)
    await userEvent.click(await body.findByRole("option", { name: "2024" }))
    await expect(await canvas.findByText("No payments found.")).toBeInTheDocument()
    await expect(month).toHaveTextContent("April")
    await expect(category).toHaveTextContent("Food")

    await userEvent.click(canvas.getByRole("button", { name: "Clear filter" }))
    await expect(category).toHaveTextContent("All categories")
    await expect(year).toHaveTextContent("2024")
    await expect(month).toHaveTextContent("April")
    await userEvent.click(year)
    await userEvent.click(await body.findByRole("option", { name: "2025" }))
    await expect(await canvas.findByRole("button", { name: /スーパー/ })).toBeInTheDocument()
  },
}

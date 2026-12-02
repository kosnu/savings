import type { Meta, StoryObj } from "@storybook/react-vite"

import { createStoryRouter } from "../../../../test/helpers/routerDecorator"
import { createPaymentHandlers } from "../../../../test/msw/handlers/payments"
import { RecentPayments } from "./RecentPayments"

const meta = {
  title: "Features/Payments/RecentPayments",
  component: RecentPayments,
  tags: ["visual-test"],
  args: { bookId: 1, cacheScope: "recent-story" },
  decorators: [createStoryRouter("/?year=2025&month=6")],
  parameters: { msw: { handlers: createPaymentHandlers() } },
} satisfies Meta<typeof RecentPayments>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  play: async ({ canvas }) => {
    await canvas.findAllByRole("button", { name: /コンビニ/ })
  },
}
export const Empty: Story = {
  play: async ({ canvas }) => {
    await canvas.findByText(/No payments for/)
  },
  parameters: { msw: { handlers: createPaymentHandlers({ initialRows: [] }) } },
}
export const Loading: Story = {
  play: async ({ canvas }) => {
    await canvas.findAllByLabelText("loading-payment-item")
  },
  parameters: { msw: { handlers: createPaymentHandlers({ get: { durationOrMode: "infinite" } }) } },
}
export const Error: Story = {
  play: async ({ canvas }) => {
    await canvas.findByRole("alert", {}, { timeout: 5000 })
  },
  parameters: { msw: { handlers: createPaymentHandlers({ get: { error: true } }) } },
}

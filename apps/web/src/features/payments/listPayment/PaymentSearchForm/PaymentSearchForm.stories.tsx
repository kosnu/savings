import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, userEvent, waitFor, within } from "storybook/test"

import { createStoryRouter, paymentsRouteBuilder } from "../../../../test/helpers/routerDecorator"
import { storyViewport } from "../../../../test/helpers/storyViewport"
import { createCategoryHandlers } from "../../../../test/msw/handlers/categories"
import { PaymentSearchForm } from "./PaymentSearchForm"

const meta = {
  title: "Features/Payments/ListPayment/PaymentSearchForm",
  component: PaymentSearchForm,
  tags: ["visual-test"],
  parameters: { msw: { handlers: createCategoryHandlers() } },
} satisfies Meta<typeof PaymentSearchForm>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  decorators: [createStoryRouter("/payments?year=2025&month=6", paymentsRouteBuilder)],
}

export const Narrow: Story = { ...Default, ...storyViewport(320, 568) }

export const ExpandedMonth: Story = {
  ...Narrow,
  play: async ({ canvas }) => {
    await userEvent.click(await canvas.findByRole("combobox", { name: "Month" }))
    await within(document.body).findByRole("listbox")
  },
}

export const DismissMonth: Story = {
  ...ExpandedMonth,
  tags: ["!visual-test", "browser-test"],
  play: async (context) => {
    await ExpandedMonth.play?.(context)
    await userEvent.keyboard("{Escape}")
    await waitFor(async () =>
      expect(within(document.body).queryByRole("listbox")).not.toBeInTheDocument(),
    )
    const month = context.canvas.getByRole("combobox", { name: "Month" })
    expect(month).toHaveFocus()
    expect(month).toHaveTextContent("June")
  },
}

export const Filtered: Story = {
  play: async ({ canvas }) => {
    await waitFor(async () =>
      expect(canvas.getByRole("combobox", { name: "Category filter" })).toHaveTextContent("Food"),
    )
  },
  decorators: [createStoryRouter("/payments?year=2025&month=6&category=10", paymentsRouteBuilder)],
}

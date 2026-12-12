import type { Meta, StoryObj } from "@storybook/react-vite"
import { userEvent, within } from "storybook/test"

import { payments } from "../../../../test/data/payments"
import { createStoryRouter, paymentsRouteBuilder } from "../../../../test/helpers/routerDecorator"
import { storyViewport } from "../../../../test/helpers/storyViewport"
import { createCategoryHandlers } from "../../../../test/msw/handlers/categories"
import { createPaymentHandlers } from "../../../../test/msw/handlers/payments"
import { mapPaymentToRow } from "../../../../test/utils/mapPaymentToRow"
import { PaymentList } from "./PaymentList"

const meta = {
  title: "Features/Payments/ListPayment/PaymentList",
  component: PaymentList,
  tags: ["visual-test"],
  parameters: {},
  decorators: [createStoryRouter("/payments?year=2025&month=06", paymentsRouteBuilder)],
  argTypes: {},
  args: {
    bookId: 1,
  },
} satisfies Meta<typeof PaymentList>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  play: async ({ canvas }) => {
    await canvas.findAllByRole("button", { name: /コンビニ/ })
  },
  parameters: {
    msw: {
      handlers: [...createPaymentHandlers(), ...createCategoryHandlers()],
    },
  },
}

export const Loading: Story = {
  play: async ({ canvas }) => {
    await canvas.findAllByLabelText("loading-payment-item")
  },
  parameters: {
    msw: {
      handlers: [
        ...createPaymentHandlers({
          get: { response: [], error: false, durationOrMode: "infinite" },
        }),
        ...createCategoryHandlers(),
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
        ...createPaymentHandlers({
          get: { error: true },
        }),
        ...createCategoryHandlers(),
      ],
    },
  },
}

const longNote = "長いメモの表示確認ABCDEFGHIJKLMNOPQRSTUVWXYZ"
const detailHandlers = [
  ...createPaymentHandlers({
    initialRows: payments.map((payment) =>
      mapPaymentToRow(payment.id === 1 ? { ...payment, note: longNote } : payment),
    ),
  }),
  ...createCategoryHandlers(),
]

function detailsStory(
  width: number,
  height: number,
  state: "view" | "note" | "amountError",
): Story {
  const viewport = storyViewport(width, height)
  return {
    ...viewport,
    parameters: { ...viewport.parameters, msw: { handlers: detailHandlers } },
    play: async ({ canvas }) => {
      await userEvent.click(await canvas.findByRole("button", { name: new RegExp(longNote) }))
      const dialog = within(
        await within(document.body).findByRole("dialog", { name: /payment details/i }),
      )
      const editNote = await dialog.findByRole("button", { name: /edit note/i })
      if (state === "note") {
        await userEvent.click(editNote)
        await dialog.findByRole("combobox", { name: "Note" })
      } else if (state === "amountError") {
        await userEvent.click(dialog.getByRole("button", { name: /edit amount/i }))
        const amount = dialog.getByRole("textbox", { name: /amount/i })
        await userEvent.clear(amount)
        await userEvent.type(amount, "-1")
        await userEvent.click(dialog.getByRole("button", { name: /save amount/i }))
        await dialog.findByText("Amount must be a non-negative integer")
      }
    },
  }
}

export const NarrowDetails = detailsStory(320, 568, "view")
export const NarrowNoteEditor = detailsStory(320, 568, "note")
export const MobileNoteEditor = detailsStory(390, 844, "note")
export const DesktopNoteEditor = detailsStory(1280, 900, "note")
export const NarrowAmountError = detailsStory(320, 568, "amountError")

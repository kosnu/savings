import type { Meta, StoryObj } from "@storybook/react-vite"
import { HttpResponse, http } from "msw"
import { expect, userEvent, within } from "storybook/test"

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

// 同日の60件を30件ずつ返し、実際のスクロール操作から追加取得と終了を確認する。
const paginatedRows = Array.from({ length: 60 }, (_, index) => ({
  ...mapPaymentToRow(payments[0]),
  id: 60 - index,
  note: `Pagination ${60 - index}`,
  category: { id: 10, name: "Food", emoji: null },
}))

export const InfiniteScroll: Story = {
  ...storyViewport(390, 844),
  tags: ["browser-test", "!visual-test"],
  parameters: {
    ...storyViewport(390, 844).parameters,
    msw: {
      handlers: [
        http.get("*/rest/v1/payments*", ({ request }) => {
          const params = new URL(request.url).searchParams
          const cursor = params.get("or")
          const rows = cursor ? paginatedRows.slice(30) : paginatedRows.slice(0, 30)
          return HttpResponse.json(rows, {
            headers: { "Content-Range": cursor ? "0-29/30" : "0-29/60" },
          })
        }),
        ...createCategoryHandlers(),
      ],
    },
  },
  play: async ({ canvas }) => {
    await canvas.findByRole("button", { name: /Pagination 31/ })
    await expect(canvas.getAllByRole("button", { name: /Pagination / })).toHaveLength(30)
    canvas
      .getByRole("button", { name: /Pagination 31/ })
      .scrollIntoView({ block: "start", behavior: "instant" })
    await canvas.findByRole("button", { name: /Pagination 1\b/ })
    await expect(canvas.getAllByRole("button", { name: /Pagination / })).toHaveLength(60)
  },
}

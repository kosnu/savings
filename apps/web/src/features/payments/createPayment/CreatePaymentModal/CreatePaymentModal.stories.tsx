import type { Meta, StoryObj } from "@storybook/react-vite"
import { QueryClientProvider } from "@tanstack/react-query"
import { expect, fn, userEvent, waitFor, within } from "storybook/test"

import { clampDateToSupportedRange } from "../../../../domain/date"
import { i18next } from "../../../../i18n"
import { createQueryClient } from "../../../../lib/queryClient"
import { ThemeProvider } from "../../../../providers/theme/ThemeProvider"
import { payments } from "../../../../test/data/payments"
import { createCategoryHandlers } from "../../../../test/msw/handlers/categories"
import { createPaymentHandlers } from "../../../../test/msw/handlers/payments"
import { mapPaymentToRow } from "../../../../test/utils/mapPaymentToRow"
import { CreatePaymentModal } from "./CreatePaymentModal"

const meta = {
  title: "Features/Payments/CreatePayment/CreatePaymentModal",
  component: CreatePaymentModal,
  parameters: {
    layout: "centered",
    msw: {
      handlers: [...createPaymentHandlers(), ...createCategoryHandlers()],
    },
  },
  argTypes: {},
  args: {
    bookId: 1,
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
} satisfies Meta<typeof CreatePaymentModal>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  args: {
    onSuccess: fn(),
  },
}

const candidateDate = clampDateToSupportedRange(new Date())
// 同じ支払いが3回あると候補になるため、長いメモ5種類を3件ずつ用意する。
const longCandidateRows = Array.from({ length: 15 }, (_, index) =>
  mapPaymentToRow({
    ...payments[0],
    id: index + 1,
    date: candidateDate,
    note: `長い候補メモ${Math.floor(index / 3) + 1}ABCDEFGHIJKLMNOPQRSTUVW`,
  }),
)

function mobileFormLayout(width: number, height: number, language: "ja" | "en"): Story {
  return {
    beforeEach: async () => {
      const previousLanguage = i18next.language
      const previousSavedLanguage = localStorage.getItem("appLanguage")
      await i18next.changeLanguage(language)
      return async () => {
        await i18next.changeLanguage(previousLanguage)
        if (previousSavedLanguage === null) {
          localStorage.removeItem("appLanguage")
        } else {
          localStorage.setItem("appLanguage", previousSavedLanguage)
        }
      }
    },
    parameters: {
      msw: {
        handlers: [
          ...createPaymentHandlers(width === 320 ? { initialRows: longCandidateRows } : {}),
          ...createCategoryHandlers(),
        ],
      },
      viewport: {
        options: {
          paymentForm: {
            name: "Payment form",
            styles: { width: `${width}px`, height: `${height}px` },
          },
        },
      },
    },
    globals: { viewport: { value: "paymentForm" } },
    play: async ({ canvasElement }) => {
      expect(window.innerWidth).toBe(width)
      expect(window.innerHeight).toBe(height)
      const t = i18next.getFixedT(language)
      const canvas = within(canvasElement)
      const body = within(canvasElement.ownerDocument.body)
      await userEvent.click(
        await canvas.findByRole("button", { name: t("payments.create.trigger") }),
      )
      const dialog = await body.findByRole("dialog", { name: t("payments.create.title") })
      // 開くアニメーションの透明度と座標が検証に影響しないようにする。
      await Promise.all(dialog.getAnimations().map(async (animation) => animation.finished))
      const form = within(dialog)
      if (width === 320) {
        await waitFor(async () =>
          expect(form.getAllByRole("button", { name: /長い候補メモ/ })).toHaveLength(5),
        )
      }
      const category = form.getByRole("combobox", { name: t("payments.category.label") })
      const amount = form.getByLabelText(t("amount.label"), { exact: false, selector: "input" })
      const note = form.getByRole("textbox", { name: t("payments.note.label") })
      const date = form.getByLabelText(t("date.label"), { exact: false })
      const submit = form.getByRole("button", { name: t("common.create") })
      const cancel = form.getByRole("button", { name: t("common.cancel") })
      const continueCreating = form
        .getByRole("checkbox", { name: t("payments.create.continue") })
        .closest("label")
      if (!continueCreating) throw new Error("続けて作成する操作のラベルがありません")
      const bounds = dialog.getBoundingClientRect()
      expect(bounds.width).toBe(width)
      for (const control of [category, amount, note, date, continueCreating, cancel, submit]) {
        const rect = control.getBoundingClientRect()
        expect(rect.left).toBeGreaterThanOrEqual(bounds.left)
        expect(rect.right).toBeLessThanOrEqual(bounds.right)
      }
      const actions = [continueCreating, cancel, submit].map((control) =>
        control.getBoundingClientRect(),
      )
      const dialogStyle = getComputedStyle(dialog)
      const contentLeft = bounds.left + dialog.clientLeft + parseFloat(dialogStyle.paddingLeft)
      const contentRight =
        bounds.left + dialog.clientLeft + dialog.clientWidth - parseFloat(dialogStyle.paddingRight)
      const labelText = within(continueCreating).getByText(t("payments.create.continue")).lastChild
      if (!(labelText instanceof Text)) {
        throw new Error("続けて作成する操作のラベル文字列がありません")
      }
      expect(continueCreating).toBeVisible()
      const labelRange = document.createRange()
      labelRange.selectNodeContents(labelText)
      const labelLines = Array.from(labelRange.getClientRects())
      expect(labelLines.length).toBeGreaterThan(0)
      for (const line of labelLines) {
        expect(line.width).toBeGreaterThan(0)
        expect(line.height).toBeGreaterThan(0)
        expect(line.left).toBeGreaterThanOrEqual(actions[0].left)
        expect(line.right).toBeLessThanOrEqual(actions[0].right)
        expect(line.top).toBeGreaterThanOrEqual(actions[0].top)
        expect(line.bottom).toBeLessThanOrEqual(actions[0].bottom)
      }
      const centerY = actions[2].top + actions[2].height / 2
      for (const rect of actions) {
        expect(rect.left).toBeGreaterThanOrEqual(contentLeft)
        expect(rect.right).toBeLessThanOrEqual(contentRight)
        expect(rect.top + rect.height / 2).toBeCloseTo(centerY, 0)
        expect(rect.height).toBeGreaterThanOrEqual(40)
      }
      expect(actions[1].left - actions[0].right).toBeGreaterThanOrEqual(12)
      expect(actions[2].left - actions[1].right).toBeGreaterThanOrEqual(12)
      expect(dialog.scrollWidth).toBe(dialog.clientWidth)
      expect(document.documentElement.scrollWidth).toBe(width)
    },
  }
}

export const NarrowForm: Story = {
  ...mobileFormLayout(320, 568, "en"),
  tags: ["browser-test"],
}
export const NarrowJapaneseForm: Story = {
  ...mobileFormLayout(320, 568, "ja"),
  tags: ["browser-test"],
}
export const MobileForm: Story = {
  ...mobileFormLayout(390, 844, "en"),
  tags: ["browser-test"],
}

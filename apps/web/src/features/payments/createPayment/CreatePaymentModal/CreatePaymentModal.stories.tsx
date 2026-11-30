import type { Meta, StoryObj } from "@storybook/react-vite"
import { QueryClientProvider } from "@tanstack/react-query"
import { expect, fn, userEvent, waitFor, within } from "storybook/test"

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

const candidateDate = new Date(2025, 5, 2, 12)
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
      mockingDate: candidateDate,
      visualTarget: async (canvasElement: HTMLElement) => {
        const t = i18next.getFixedT(language)
        const dialog = await within(canvasElement.ownerDocument.body).findByRole("dialog", {
          name: t("payments.create.title"),
        })
        const checkbox = within(dialog).getByRole("checkbox", {
          name: t("payments.create.continue"),
        })
        const actions = checkbox.closest<HTMLElement>(":has(button[type=submit])")
        if (!actions) throw new Error("作成フォームの操作欄が見つかりません")
        return actions
      },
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
      const t = i18next.getFixedT(language)
      const canvas = within(canvasElement)
      const body = within(canvasElement.ownerDocument.body)
      await userEvent.click(
        await canvas.findByRole("button", { name: t("payments.create.trigger") }),
      )
      const dialog = await body.findByRole("dialog", { name: t("payments.create.title") })
      // シートの登場アニメーションが終わった表示を使う。
      await Promise.all(dialog.getAnimations().map(async (animation) => animation.finished))
      const form = within(dialog)
      if (width === 320) {
        await waitFor(async () =>
          expect(form.getAllByRole("button", { name: /長い候補メモ/ })).toHaveLength(5),
        )
      }
    },
    afterEach: ({ canvasElement }) => {
      const dialog = within(canvasElement.ownerDocument.body).getByRole("dialog")
      const t = i18next.getFixedT(language)
      const form = within(dialog)
      const continueLabel = form
        .getByRole("checkbox", { name: t("payments.create.continue") })
        .closest("label")
      if (!continueLabel) throw new Error("続けて作成する操作のラベルがありません")
      const actions = [
        continueLabel,
        form.getByRole("button", { name: t("common.cancel") }),
        form.getByRole("button", { name: t("common.create") }),
      ]
      const controls = [
        form.getByLabelText(t("date.label"), { exact: false }),
        form.getByLabelText(t("amount.label"), { exact: false, selector: "input" }),
        form.getByRole("combobox", { name: t("payments.category.label") }),
        form.getByRole("textbox", { name: t("payments.note.label") }),
        ...actions,
      ]
      expect(dialog.getBoundingClientRect().width).toBe(window.innerWidth)
      for (const control of controls) {
        const { left, right } = control.getBoundingClientRect()
        expect(left).toBeGreaterThanOrEqual(0)
        expect(right).toBeLessThanOrEqual(window.innerWidth)
      }
      const actionBounds = actions.map((action) => action.getBoundingClientRect())
      for (const [index, rect] of actionBounds.entries()) {
        expect(rect.height).toBeGreaterThanOrEqual(40)
        for (const other of actionBounds.slice(index + 1)) {
          const gap = Math.max(
            other.left - rect.right,
            rect.left - other.right,
            other.top - rect.bottom,
            rect.top - other.bottom,
          )
          expect(gap).toBeGreaterThanOrEqual(12)
        }
      }
      expect(dialog.scrollWidth).toBeLessThanOrEqual(dialog.clientWidth)
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth)
    },
  }
}

export const NarrowForm: Story = {
  ...mobileFormLayout(320, 568, "en"),
  tags: ["visual-test"],
}
export const NarrowJapaneseForm: Story = {
  ...mobileFormLayout(320, 568, "ja"),
  tags: ["visual-test"],
}
export const MobileForm: Story = {
  ...mobileFormLayout(390, 844, "en"),
  tags: ["browser-test"],
}

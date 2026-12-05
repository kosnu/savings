import type { Meta, StoryObj } from "@storybook/react-vite"
import { QueryClientProvider } from "@tanstack/react-query"
import { expect, fn, userEvent, waitFor, within } from "storybook/test"

import { i18next } from "../../../../i18n"
import { createQueryClient } from "../../../../lib/queryClient"
import { ThemeProvider } from "../../../../providers/theme/ThemeProvider"
import { payments } from "../../../../test/data/payments"
import { storyViewport } from "../../../../test/helpers/storyViewport"
import { createCategoryHandlers } from "../../../../test/msw/handlers/categories"
import { createPaymentHandlers } from "../../../../test/msw/handlers/payments"
import { mapPaymentToRow } from "../../../../test/utils/mapPaymentToRow"
import { CreatePaymentModal } from "./CreatePaymentModal"

const meta = {
  title: "Features/Payments/CreatePayment/CreatePaymentModal",
  component: CreatePaymentModal,
  tags: ["visual-test"],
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

const candidateDate = new Date(2025, 5, 15)
// 同じ支払いが3回あると候補になるため、長いメモ5種類を3件ずつ用意する。
const longCandidateRows = Array.from({ length: 15 }, (_, index) =>
  mapPaymentToRow({
    ...payments[0],
    id: index + 1,
    date: candidateDate,
    note: `長い候補メモ${Math.floor(index / 3) + 1}ABCDEFGHIJKLMNOPQRSTUVW`,
  }),
)

function openForm(width: number, height: number, language: "ja" | "en"): Story {
  return {
    ...storyViewport(width, height),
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
      ...storyViewport(width, height).parameters,
      mockingDate: candidateDate,
      msw: {
        handlers: [
          ...createPaymentHandlers(width === 320 ? { initialRows: longCandidateRows } : {}),
          ...createCategoryHandlers(),
        ],
      },
    },
    play: async ({ canvasElement }) => {
      const t = i18next.getFixedT(language)
      const canvas = within(canvasElement)
      const body = within(canvasElement.ownerDocument.body)
      await userEvent.click(
        await canvas.findByRole("button", { name: t("payments.create.trigger") }),
      )
      const dialog = await body.findByRole("dialog", { name: t("payments.create.title") })
      const form = within(dialog)
      if (width === 320) {
        await waitFor(async () =>
          expect(form.getAllByRole("button", { name: /長い候補メモ/ })).toHaveLength(5),
        )
      }
      await form.findByRole("combobox", { name: t("payments.category.label") })
    },
  }
}

export const Open: Story = openForm(1280, 900, "en")
export const NarrowForm: Story = openForm(320, 568, "en")
export const NarrowJapaneseForm: Story = openForm(320, 568, "ja")
export const MobileForm: Story = openForm(390, 844, "en")

function showActions(form: Story): Story {
  return {
    ...form,
    play: async (context) => {
      await form.play?.(context)
      const dialog = within(await within(document.body).findByRole("dialog"))
      dialog
        .getByRole("button", { name: i18next.t("common.create") })
        .scrollIntoView({ block: "end", behavior: "instant" })
    },
  }
}

export const NarrowActions = showActions(NarrowForm)
export const NarrowJapaneseActions = showActions(NarrowJapaneseForm)

function actionSizes(form: Story): Story {
  return {
    ...form,
    play: async (context) => {
      await form.play?.(context)
      const dialog = within(await within(document.body).findByRole("dialog"))
      const label = dialog
        .getByRole("checkbox", { name: i18next.t("payments.create.continue") })
        .closest("label")
      if (!label) throw new Error("操作ラベルがありません")
      const controls = [
        label,
        dialog.getByRole("button", { name: i18next.t("common.cancel") }),
        dialog.getByRole("button", { name: i18next.t("common.create") }),
      ]
      const [toggle, cancel, submit] = controls.map((control) => control.getBoundingClientRect())
      for (const { height } of [toggle, cancel, submit]) expect(height).toBeGreaterThanOrEqual(40)
      expect(cancel.left - toggle.right).toBeGreaterThanOrEqual(12)
      expect(submit.left - cancel.right).toBeGreaterThanOrEqual(12)
    },
  }
}

export const NarrowActionSizes: Story = {
  ...actionSizes(NarrowForm),
  tags: ["!visual-test", "browser-test", "dimension-test"],
}
export const JapaneseActionSizes: Story = {
  ...actionSizes(NarrowJapaneseForm),
  tags: ["!visual-test", "browser-test", "dimension-test"],
}
export const MobileActionSizes: Story = {
  ...actionSizes(MobileForm),
  tags: ["!visual-test", "browser-test", "dimension-test"],
}

export const CategorySelectionDuringViewportResize: Story = {
  ...MobileForm,
  tags: ["!visual-test", "browser-test"],
  play: async (context) => {
    await MobileForm.play?.(context)
    const body = within(context.canvasElement.ownerDocument.body)
    const dialog = within(await body.findByRole("dialog", { name: "Create payment" }))
    const category = await dialog.findByRole("combobox", { name: "Category" })
    const amount = dialog.getByRole("textbox", { name: "Amount*" })
    await expect(amount).toHaveFocus()
    const viewport = window.visualViewport
    if (!viewport) throw new Error("Visual Viewport がありません")
    const originalHeight = viewport.height
    const heightDescriptor = Object.getOwnPropertyDescriptor(viewport, "height")
    // レイアウト寸法を保ち、一覧全体がカテゴリ欄の下に収まらない表示領域を再現する。
    let visibleHeight = category.getBoundingClientRect().bottom + 60
    Object.defineProperty(viewport, "height", { configurable: true, get: () => visibleHeight })
    try {
      await userEvent.pointer([{ keys: "[TouchA>]", target: category }, { keys: "[/TouchA]" }])
      await expect(category).toHaveAttribute("aria-expanded", "false")
      await expect(body.queryByRole("listbox")).not.toBeInTheDocument()

      visibleHeight = originalHeight
      viewport.dispatchEvent(new Event("resize"))
      await expect(category).toHaveAttribute("aria-expanded", "false")
      window.dispatchEvent(new Event("resize"))

      const listbox = await body.findByRole("listbox")
      await body.findByRole("option", { name: "Entertainment" })
      const option = await body.findByRole("option", { name: "Food" })
      await waitFor(() => {
        expect(category).toHaveAttribute("aria-expanded", "true")
        expect(listbox).toHaveAttribute("data-side", "bottom")
        expect(listbox.getBoundingClientRect().top).toBeGreaterThanOrEqual(
          category.getBoundingClientRect().bottom,
        )
        const { x, y, width, height } = option.getBoundingClientRect()
        expect(option.contains(document.elementFromPoint(x + width / 2, y + height / 2))).toBe(true)
      })
      await userEvent.pointer([{ keys: "[TouchA>]", target: option }, { keys: "[/TouchA]" }])
      await expect(category).toHaveTextContent("Food")
      await waitFor(async () => expect(category).toHaveFocus())

      for (const control of [amount, category]) {
        await userEvent.keyboard("{Enter}")
        await body.findByRole("listbox")
        // 一覧の表示中は背後の入力欄を直接操作できないため、実際にクリックが届く要素を使う。
        const { x, y, width, height } = control.getBoundingClientRect()
        const target = document.elementFromPoint(x + width / 2, y + height / 2)
        if (!target) throw new Error("クリック位置に要素がありません")
        await userEvent.click(target)
        await waitFor(async () => expect(category).toHaveFocus())
        await expect(body.queryByRole("listbox")).not.toBeInTheDocument()
        await expect(category).toHaveTextContent("Food")
      }

      await userEvent.keyboard("{Enter}")
      await body.findByRole("listbox")
      await userEvent.keyboard("{Escape}")
      await waitFor(async () => expect(category).toHaveFocus())
      await expect(body.queryByRole("listbox")).not.toBeInTheDocument()
      await expect(category).toHaveTextContent("Food")
    } finally {
      if (heightDescriptor) Object.defineProperty(viewport, "height", heightDescriptor)
      else Reflect.deleteProperty(viewport, "height")
    }
  },
}

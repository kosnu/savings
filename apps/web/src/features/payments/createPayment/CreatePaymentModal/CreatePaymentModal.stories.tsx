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

function openForm(
  width: number,
  height: number,
  language: "ja" | "en",
  withCandidates = false,
): Story {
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
          ...createPaymentHandlers(withCandidates ? { initialRows: longCandidateRows } : {}),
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
      if (withCandidates) {
        await waitFor(async () =>
          expect(form.getAllByRole("button", { name: /長い候補メモ/ })).toHaveLength(5),
        )
      }
      await form.findByRole("combobox", { name: t("payments.category.label") })
    },
  }
}

export const Open: Story = openForm(1280, 900, "en")
export const NarrowForm: Story = openForm(320, 568, "en", true)
export const NarrowJapaneseForm: Story = openForm(320, 568, "ja", true)
export const MobileForm: Story = openForm(390, 844, "en")

export const ContinuousModeKeyboard: Story = {
  ...Open,
  tags: ["!visual-test", "browser-test"],
  play: async (context) => {
    await Open.play?.(context)
    const form = within(await within(context.canvasElement.ownerDocument.body).findByRole("dialog"))
    const checkbox = form.getByRole("checkbox", { name: i18next.t("payments.create.continue") })
    const cancel = form.getByRole("button", { name: i18next.t("common.cancel") })
    cancel.focus()
    await userEvent.tab({ shift: true })
    await expect(checkbox).toHaveFocus()
    await userEvent.keyboard("[Space]")
    await expect(checkbox).toBeChecked()
    await expect(checkbox).toHaveFocus()
    await userEvent.tab()
    await expect(cancel).toHaveFocus()
  },
}

function selectLastFrequentPayment(width: number, height: number): Story {
  const story = openForm(width, height, "en", true)
  return {
    ...story,
    play: async (context) => {
      await story.play?.(context)
      const dialog = within(context.canvasElement.ownerDocument.body).getByRole("dialog")
      const fields = within(dialog)
      const group = fields.getByRole("group", { name: "Frequent payments" })
      const form = group.closest("form")
      if (!form) throw new Error("支払い作成フォームがありません")
      const candidates = within(group).getAllByRole("button")
      const last = candidates[candidates.length - 1]
      const bounds = group.getBoundingClientRect()

      expect(window.innerWidth).toBe(width)
      expect(dialog.scrollWidth).toBeLessThanOrEqual(dialog.clientWidth)
      expect(form.scrollWidth).toBeLessThanOrEqual(form.clientWidth)
      for (const candidate of candidates) {
        expect(candidate.offsetTop).toBe(candidates[0].offsetTop)
      }
      if (width < 768) {
        expect(candidates[1].getBoundingClientRect().left).toBeLessThan(bounds.right)
      }
      expect(["auto", "scroll"]).toContain(getComputedStyle(group).overflowX)
      expect(last.getBoundingClientRect().left).toBeGreaterThanOrEqual(bounds.right)

      group.scrollLeft = group.scrollWidth
      expect(group.scrollLeft).toBeGreaterThan(0)
      const visible = last.getBoundingClientRect()
      expect(visible.left).toBeGreaterThanOrEqual(bounds.left - 1)
      expect(visible.right).toBeLessThanOrEqual(bounds.right + 1)
      await userEvent.click(last)
      await expect(fields.getByRole("combobox", { name: "Note" })).toHaveValue(
        "長い候補メモ5ABCDEFGHIJKLMNOPQRSTUVW",
      )
      await expect(fields.getByRole("textbox", { name: "Amount*" })).toHaveValue("1000")
      await waitFor(async () =>
        expect(fields.getByRole("combobox", { name: "Category" })).toHaveTextContent("Food"),
      )
    },
  }
}

export const NarrowFrequentPaymentScroll: Story = {
  ...selectLastFrequentPayment(320, 568),
  tags: ["!visual-test", "browser-test", "dimension-test"],
}
export const MobileFrequentPaymentScroll: Story = {
  ...selectLastFrequentPayment(390, 844),
  tags: ["!visual-test", "browser-test", "dimension-test"],
}
export const DesktopFrequentPaymentScroll: Story = {
  ...selectLastFrequentPayment(768, 844),
  tags: ["!visual-test", "browser-test", "dimension-test"],
}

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
      const popup = await within(document.body).findByRole("dialog")
      // スライド中は座標の丸めで、40px の操作領域がわずかに小さく計測される。
      await Promise.all(popup.getAnimations().map(async (animation) => animation.finished))
      const dialog = within(popup)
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

const mobileWithNotes = openForm(390, 844, "en", true)

export const NoteSuggestionTrigger: Story = {
  ...mobileWithNotes,
  tags: ["!visual-test", "browser-test", "dimension-test"],
  play: async (context) => {
    await mobileWithNotes.play?.(context)
    const body = within(context.canvasElement.ownerDocument.body)
    const fields = within(body.getByRole("dialog", { name: "Create payment" }))
    const note = fields.getByRole("combobox", { name: "Note" })
    const trigger = fields.getByRole("button", { name: "Toggle note suggestions" })
    const field = note.getBoundingClientRect()
    const button = trigger.getBoundingClientRect()
    expect(button.right).toBeCloseTo(field.right)
    expect(button.height).toBeGreaterThanOrEqual(40)
    expect(button.width).toBeGreaterThanOrEqual(40)
    const category = fields.getByRole("combobox", { name: "Category" })
    const categoryIcon = category.querySelector("svg")
    const noteIcon = trigger.querySelector("svg")
    if (!categoryIcon || !noteIcon) throw new Error("カテゴリとメモの矢印が必要です")
    expect(noteIcon.innerHTML).toBe(categoryIcon.innerHTML)
    expect(noteIcon.getAttribute("viewBox")).toBe(categoryIcon.getAttribute("viewBox"))
    const categoryBounds = categoryIcon.getBoundingClientRect()
    const noteBounds = noteIcon.getBoundingClientRect()
    expect(noteBounds.width).toBeCloseTo(categoryBounds.width)
    expect(noteBounds.height).toBeCloseTo(categoryBounds.height)
    expect(getComputedStyle(noteIcon).color).toBe(getComputedStyle(categoryIcon).color)
    expect(field.right - noteBounds.right).toBeCloseTo(
      category.getBoundingClientRect().right - categoryBounds.right,
    )
    // CSS の :hover は実ブラウザのポインター操作で確認する。
    if (import.meta.env.MODE === "test") {
      const { page } = await import("vitest/browser")
      for (const [control, icon] of [
        [category, categoryIcon],
        [trigger, noteIcon],
      ] as const) {
        // 矢印自身と、矢印を囲む要素からトリガーまでの背景を比較する。
        const layers = [control, ...control.querySelectorAll("*")].filter((element) =>
          element.contains(icon),
        )
        const backgrounds = () => layers.map((element) => getComputedStyle(element).backgroundColor)
        const before = backgrounds()
        await page.elementLocator(icon).hover()
        expect(icon.matches(":hover")).toBe(true)
        expect(backgrounds()).toEqual(before)
      }
    }
    await userEvent.pointer({ keys: "[TouchA]", target: trigger })
    const option = await body.findByRole("option", {
      name: "長い候補メモ1ABCDEFGHIJKLMNOPQRSTUVW",
    })
    await userEvent.pointer({ keys: "[TouchA]", target: option })
    await expect(note).toHaveValue("長い候補メモ1ABCDEFGHIJKLMNOPQRSTUVW")
    await expect(note).toHaveFocus()
    await waitFor(async () => expect(body.queryByRole("listbox")).not.toBeInTheDocument())
  },
}

export const NoteSelectionDuringViewportResize: Story = {
  ...mobileWithNotes,
  tags: ["!visual-test", "browser-test", "dimension-test"],
  play: async (context) => {
    await mobileWithNotes.play?.(context)
    const body = within(context.canvasElement.ownerDocument.body)
    const dialog = body.getByRole("dialog", { name: "Create payment" })
    const fields = within(dialog)
    const note = fields.getByRole("combobox", { name: "Note" })
    const amount = fields.getByRole("textbox", { name: "Amount*" })
    const viewport = window.visualViewport
    if (!viewport) throw new Error("Visual Viewport がありません")

    await userEvent.pointer({ keys: "[TouchA]", target: note })
    const list = await body.findByRole("listbox")
    const popup = list.parentElement
    if (!popup) throw new Error("候補の表示領域がありません")
    const initialHeight = viewport.height
    // キーボードの表示中に使える高さが段階的に減る状況を再現する。
    let height = initialHeight
    Object.defineProperty(viewport, "height", { configurable: true, get: () => height })
    try {
      for (const decrease of [120, 240, 320]) {
        height = initialHeight - decrease
        viewport.dispatchEvent(new Event("resize"))
        await waitFor(() => {
          const input = note.getBoundingClientRect()
          const bounds = popup.getBoundingClientRect()
          expect(bounds.height).toBeGreaterThan(0)
          expect(bounds.top).toBeGreaterThanOrEqual(0)
          expect(bounds.bottom).toBeLessThanOrEqual(height)
          expect(
            Math.min(Math.abs(input.bottom - bounds.top), Math.abs(input.top - bounds.bottom)),
          ).toBeLessThanOrEqual(10)
        })
      }
      const first = within(list).getAllByRole("option")[0]
      await userEvent.pointer({ keys: "[TouchA]", target: first })
      await expect(note).toHaveValue("長い候補メモ1ABCDEFGHIJKLMNOPQRSTUVW")
      await expect(note).toHaveFocus()
      await expect(amount).toHaveValue("")
    } finally {
      Reflect.deleteProperty(viewport, "height")
      viewport.dispatchEvent(new Event("resize"))
    }
  },
}

export const CategorySelectionDuringViewportResize: Story = {
  ...MobileForm,
  tags: ["!visual-test", "browser-test", "dimension-test"],
  play: async (context) => {
    await MobileForm.play?.(context)
    const body = within(context.canvasElement.ownerDocument.body)
    const dialogElement = await body.findByRole("dialog", { name: "Create payment" })
    const dialog = within(dialogElement)
    const category = await dialog.findByRole("combobox", { name: "Category" })
    const amount = dialog.getByRole("textbox", { name: "Amount*" })
    await expect(amount).toHaveFocus()
    const viewport = window.visualViewport
    if (!viewport) throw new Error("Visual Viewport がありません")

    // 実機のキーボードではなく、表示領域が収納途中で段階的に広がる状況を再現する。
    const initialHeight = viewport.height
    const simulatedKeyboardHeight = Math.min(240, initialHeight * 0.4)
    let visibleHeight = initialHeight - simulatedKeyboardHeight
    Object.defineProperty(viewport, "height", { configurable: true, get: () => visibleHeight })
    const resizeViewport = (height: number) => {
      visibleHeight = height
      viewport.dispatchEvent(new Event("resize"))
      window.dispatchEvent(new Event("resize"))
    }
    try {
      await userEvent.pointer([{ keys: "[TouchA>]", target: category }, { keys: "[/TouchA]" }])
      await expect(dialog.queryByRole("listbox")).not.toBeInTheDocument()
      resizeViewport(initialHeight - simulatedKeyboardHeight / 2)
      await expect(dialog.queryByRole("listbox")).not.toBeInTheDocument()
      resizeViewport(initialHeight)
      await expect(await dialog.findByRole("listbox")).toBeVisible()
      await expect(category).toHaveAttribute("aria-expanded", "true")
    } finally {
      Reflect.deleteProperty(viewport, "height")
    }

    // 未編集での Escape は、支払い作成ではなく一覧だけを閉じる。
    await userEvent.keyboard("{Escape}")
    await waitFor(async () => expect(category).toHaveFocus())
    await expect(dialogElement).toBeVisible()
    await waitFor(async () => expect(dialog.queryByRole("listbox")).not.toBeInTheDocument())

    await userEvent.keyboard("{Enter}")
    const food = await dialog.findByRole("option", { name: "Food" })
    await userEvent.pointer([{ keys: "[TouchA>]", target: food }, { keys: "[/TouchA]" }])
    await expect(category).toHaveTextContent("Food")
    await waitFor(async () => expect(category).toHaveFocus())

    await userEvent.keyboard("{Enter}")
    await dialog.findByRole("listbox")
    await userEvent.click(category)
    await waitFor(async () => expect(category).toHaveFocus())
    await waitFor(async () => expect(dialog.queryByRole("listbox")).not.toBeInTheDocument())
    await expect(category).toHaveTextContent("Food")

    await userEvent.keyboard("{Enter}")
    await dialog.findByRole("listbox")
    await userEvent.click(amount)
    await waitFor(async () => expect(amount).toHaveFocus())
    await waitFor(async () => expect(dialog.queryByRole("listbox")).not.toBeInTheDocument())
    await expect(category).toHaveTextContent("Food")
  },
}

function cancelDateSelection(width: number, height: number): Story {
  const story = openForm(width, height, "en")
  return {
    ...story,
    play: async (context) => {
      await story.play?.(context)
      const body = within(context.canvasElement.ownerDocument.body)
      const dialog = body.getByRole("dialog", { name: "Create payment" })
      const date = within(dialog).getByRole("textbox", { name: /date/i })
      if (!(date instanceof HTMLInputElement)) throw new Error("日付入力欄が見つかりません")
      const initialDate = date.value
      date.focus()
      await userEvent.keyboard("{Enter}")
      const calendar = await body.findByRole("dialog", { name: "Pick a date" })
      await waitFor(async () => expect(calendar.contains(document.activeElement)).toBe(true))
      await userEvent.keyboard("{Escape}")
      await waitFor(async () => expect(date).toHaveFocus())
      await expect(calendar).not.toBeInTheDocument()
      await expect(date).toHaveValue(initialDate)
      await expect(dialog).toBeVisible()
    },
  }
}

export const DesktopCancelDateSelection: Story = {
  ...cancelDateSelection(1280, 900),
  tags: ["browser-test", "!visual-test"],
}
export const MobileCancelDateSelection: Story = {
  ...cancelDateSelection(390, 844),
  tags: ["browser-test", "!visual-test"],
}

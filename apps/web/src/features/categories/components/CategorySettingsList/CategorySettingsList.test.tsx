import { composeStories } from "@storybook/react-vite"
import type { ReactElement } from "react"
import { beforeEach, describe, expect, test } from "vite-plus/test"

import { i18next } from "../../../../i18n"
import {
  type CategorySettingsResponseRow,
  createCategorySettingsHandlers,
} from "../../../../test/msw/handlers/categorySettings"
import { createEmojiHandlers } from "../../../../test/msw/handlers/emoji"
import { server } from "../../../../test/msw/server"
import { act, render, screen, waitFor, within } from "../../../../test/test-utils"
import * as stories from "./CategorySettingsList.stories"

const { Default, MobileEmojiPicker } = composeStories(stories)

const defaultCategorySettingsResponse: CategorySettingsResponseRow[] = [
  {
    id: 10,
    book_id: 1,
    name: "Food",
    category_pins: [{ id: 10, category_id: 10 }],
  },
  {
    id: 20,
    book_id: 1,
    name: "Daily Necessities",
    category_pins: [],
  },
  {
    id: 30,
    book_id: 1,
    name: "Entertainment",
    category_pins: [],
  },
]

const renamedCategorySettingsResponse = defaultCategorySettingsResponse.map((row) =>
  row.id === 10 ? { ...row, name: "Groceries" } : row,
)

const createdCategoryResponse: CategorySettingsResponseRow[] = [
  ...defaultCategorySettingsResponse,
  {
    id: 999,
    book_id: 1,
    name: "Groceries",
    category_pins: [],
  },
]

async function renderCategorySettingsList(story: ReactElement) {
  return await act(async () => {
    return render(story)
  })
}

describe("CategorySettingsList", () => {
  beforeEach(() => {
    server.resetHandlers(...createCategorySettingsHandlers())
  })

  test("MobileEmojiPicker の日本語表示が共有言語、保存設定、次の Story に影響しない", async () => {
    const language = i18next.language
    const saved = localStorage.getItem("appLanguage")

    await MobileEmojiPicker.load()
    server.use(...createEmojiHandlers())
    const { user, unmount } = await renderCategorySettingsList(<MobileEmojiPicker />)

    expect(await screen.findByLabelText("Daily Necessities のカテゴリ設定")).toHaveTextContent(
      "未設定",
    )
    await user.click(screen.getByRole("button", { name: "カテゴリを作成" }))
    const trigger = screen.getByRole("button", { name: "アイコンを選ぶ" })
    expect(trigger).not.toHaveTextContent("未設定")
    expect(trigger).toHaveAccessibleDescription("未設定")
    await user.click(trigger)
    const sushi = await screen.findByRole("gridcell", { name: "すし" })
    expect(screen.getByRole("searchbox", { name: "絵文字を検索" })).not.toHaveFocus()
    await user.click(sushi)
    expect(trigger).toHaveTextContent("🍣")
    expect(i18next.language).toBe(language)
    expect(localStorage.getItem("appLanguage")).toBe(saved)
    unmount()

    await renderCategorySettingsList(<Default />)
    expect(await screen.findByRole("button", { name: "Create category" })).toBeVisible()
    expect(i18next.language).toBe(language)
    expect(localStorage.getItem("appLanguage")).toBe(saved)
  })

  test("カテゴリ名とピン状態を表示する", async () => {
    await renderCategorySettingsList(<Default />)

    expect(await screen.findByText("Categories")).toBeInTheDocument()
    expect(screen.getByText("Name")).toBeInTheDocument()
    expect(screen.getByText("Budget")).toBeInTheDocument()
    expect(
      within(screen.getByText("Name").parentElement!).queryByText("Pin"),
    ).not.toBeInTheDocument()
    expect(await screen.findByText("Food")).toBeInTheDocument()
    expect(screen.getByText("Daily Necessities")).toBeInTheDocument()
    expect(screen.getByText("Entertainment")).toBeInTheDocument()
    expect(screen.getAllByText("¥30,000")).not.toHaveLength(0)
    expect(screen.getAllByText("Not set")).not.toHaveLength(0)
    expect(screen.queryByText("-")).not.toBeInTheDocument()
    expect(
      within(screen.getByLabelText("Food category settings")).getAllByText("Pin").length,
    ).toBeGreaterThan(0)
    expect(
      within(screen.getByLabelText("Daily Necessities category settings")).queryByText("Pin"),
    ).not.toBeInTheDocument()
    expect(
      within(screen.getByLabelText("Entertainment category settings")).queryByText("Pin"),
    ).not.toBeInTheDocument()
    expect(screen.queryByText("Pinned")).not.toBeInTheDocument()
    expect(screen.queryByText("Not pinned")).not.toBeInTheDocument()
    expect(await screen.findAllByRole("button", { name: /edit .* category/i })).not.toHaveLength(0)
    expect(await screen.findAllByRole("button", { name: /delete .* category/i })).not.toHaveLength(
      0,
    )
  })

  test("0円予算と予算なし状態を区別して表示する", async () => {
    server.resetHandlers(
      ...createCategorySettingsHandlers({
        response: defaultCategorySettingsResponse,
        budgetResponse: [
          { category_id: 10, status: "amount", amount: 0 },
          { category_id: 20, status: "none", amount: null },
        ],
      }),
    )

    await renderCategorySettingsList(<Default />)

    expect(await screen.findByLabelText("Food category settings")).toHaveTextContent("¥0")
    expect(await screen.findByLabelText("Daily Necessities category settings")).toHaveTextContent(
      "No budget",
    )
    expect(await screen.findByLabelText("Entertainment category settings")).toHaveTextContent(
      "Not set",
    )
  })

  test("desktop列のヘッダーと行を同じgrid構造に置く", async () => {
    await renderCategorySettingsList(<Default />)

    const foodRow = await screen.findByLabelText("Food category settings")
    const dailyNecessitiesRow = await screen.findByLabelText("Daily Necessities category settings")
    const listGrid = foodRow.parentElement
    const budgetHeader = within(listGrid!).getByText("Budget")

    expect(budgetHeader.parentElement?.parentElement).toBe(listGrid)
    expect(dailyNecessitiesRow.parentElement).toBe(listGrid)
  })

  test("絵文字だけを変更して一覧を開き直しても、他のカテゴリと未設定の表示を維持する", async () => {
    server.resetHandlers(
      ...createCategorySettingsHandlers({
        response: [
          {
            id: 10,
            book_id: 1,
            name: "食費",
            emoji: "🍽️",
            category_pins: [{ id: 1, category_id: 10 }],
          },
          { id: 20, book_id: 1, name: "交通費", emoji: "🚃", category_pins: [] },
          { id: 30, book_id: 1, name: "その他", emoji: null, category_pins: [] },
        ],
      }),
    )
    const { user, unmount } = await renderCategorySettingsList(<Default />)
    expect(await screen.findByText("🍽️ 食費")).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Edit 食費 category" }))
    const dialog = within(await screen.findByRole("dialog"))
    expect(dialog.getByRole("textbox", { name: "Name" })).toHaveValue("食費")
    server.use(...createEmojiHandlers())
    const trigger = dialog.getByRole("button", { name: "Choose icon" })
    expect(trigger).toHaveTextContent("🍽️")
    await user.click(trigger)
    await user.click(await screen.findByRole("gridcell", { name: "Sushi" }))
    await user.click(dialog.getByRole("button", { name: "Save" }))
    expect(await screen.findByText("🍣 食費")).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    unmount()

    const reopened = await renderCategorySettingsList(<Default />)
    expect(await screen.findByText("🍣 食費")).toBeInTheDocument()
    expect(screen.getByText("🚃 交通費")).toBeInTheDocument()
    expect(screen.getByText("その他")).toBeInTheDocument()
    const food = within(screen.getByLabelText("食費 category settings"))
    expect(food.getByText("Pin")).toBeInTheDocument()
    expect(food.getByText("¥30,000")).toBeInTheDocument()

    await reopened.user.click(food.getByRole("button", { name: "Edit 食費 category" }))
    const savedEmoji = await screen.findByRole("button", { name: "Choose icon" })
    expect(savedEmoji).toHaveTextContent("🍣")
    await reopened.user.click(savedEmoji)
    await reopened.user.click(await screen.findByRole("button", { name: "Clear icon" }))
    await reopened.user.click(screen.getByRole("button", { name: "Save" }))
    expect((await screen.findByText("食費")).textContent).toBe("食費")
    expect(screen.getByText("🚃 交通費")).toBeInTheDocument()
  })

  test("保存後の一覧再取得に失敗した場合は入力を保ち、保存済みであることを伝える", async () => {
    const { user } = await renderCategorySettingsList(<Default />)
    await user.click(await screen.findByRole("button", { name: "Edit Food category" }))
    const dialog = within(await screen.findByRole("dialog"))
    server.use(...createEmojiHandlers())
    const trigger = dialog.getByRole("button", { name: "Choose icon" })
    await user.click(trigger)
    await user.click(await screen.findByRole("gridcell", { name: "Sushi" }))
    server.use(...createCategorySettingsHandlers({ error: true }))
    await user.click(dialog.getByRole("button", { name: "Save" }))

    expect(await dialog.findByRole("alert")).toHaveTextContent(
      "Category saved. Reload the page to see your changes.",
    )
    expect(trigger).toHaveTextContent("🍣")
    expect(trigger).toBeDisabled()
    expect(dialog.getByRole("button", { name: "Save" })).toBeDisabled()
    expect(dialog.getByRole("button", { name: "Cancel" })).toBeEnabled()
  })

  test("カテゴリ名を更新して一覧に反映する", async () => {
    server.resetHandlers(
      ...createCategorySettingsHandlers({ response: defaultCategorySettingsResponse }),
    )
    const { user } = await renderCategorySettingsList(<Default />)

    await user.click(
      within(await screen.findByLabelText("Food category settings")).getByRole("button", {
        name: /edit food category/i,
      }),
    )

    const dialog = await screen.findByRole("dialog", { name: "Edit category" })

    await user.clear(within(dialog).getByRole("textbox", { name: /Name/ }))
    await user.type(within(dialog).getByRole("textbox", { name: /Name/ }), "Groceries")
    server.resetHandlers(
      ...createCategorySettingsHandlers({ response: renamedCategorySettingsResponse }),
    )
    await user.click(within(dialog).getByRole("button", { name: "Save" }))

    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Edit category" })).not.toBeInTheDocument()
    })
    expect(await screen.findByText("Groceries")).toBeInTheDocument()
    expect(screen.queryByLabelText("Food category settings")).not.toBeInTheDocument()
    expect(await screen.findByLabelText("Groceries category settings")).toBeInTheDocument()
  })

  test("カテゴリを作成して一覧に反映する", async () => {
    server.resetHandlers(
      ...createCategorySettingsHandlers({ response: defaultCategorySettingsResponse }),
    )
    const { user } = await renderCategorySettingsList(<Default />)

    await user.click(await screen.findByRole("button", { name: "Create category" }))
    const dialog = await screen.findByRole("dialog", { name: "Create category" })

    await user.type(within(dialog).getByRole("textbox", { name: /Name/ }), "Groceries")
    server.resetHandlers(...createCategorySettingsHandlers({ response: createdCategoryResponse }))
    await user.click(within(dialog).getByRole("button", { name: "Create" }))

    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Create category" })).not.toBeInTheDocument()
    })
    expect(await screen.findByLabelText("Groceries category settings")).toBeInTheDocument()
  })

  test("カテゴリを削除して一覧に反映する", async () => {
    server.resetHandlers(
      ...createCategorySettingsHandlers({ response: defaultCategorySettingsResponse }),
    )
    const { user } = await renderCategorySettingsList(<Default />)

    await user.click(
      within(await screen.findByLabelText("Food category settings")).getByRole("button", {
        name: /delete food category/i,
      }),
    )

    const dialog = await screen.findByRole("dialog", {
      name: "Delete this category?",
    })
    expect(
      within(dialog).getByText(
        "Payments keep their records, but this category and its budget will no longer be available.",
      ),
    ).toBeInTheDocument()
    await user.click(within(dialog).getByRole("button", { name: /^delete$/i }))

    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: "Delete this category?" }),
      ).not.toBeInTheDocument()
    })
    await waitFor(() => {
      expect(screen.queryByLabelText("Food category settings")).not.toBeInTheDocument()
    })
    expect(await screen.findByLabelText("Daily Necessities category settings")).toBeInTheDocument()
    expect(await screen.findByLabelText("Entertainment category settings")).toBeInTheDocument()
  })

  test("カテゴリ削除失敗時は対象カテゴリ行を残す", async () => {
    server.resetHandlers(
      ...createCategorySettingsHandlers({
        response: defaultCategorySettingsResponse,
        delete: { error: true },
      }),
    )
    const { user } = await renderCategorySettingsList(<Default />)

    await user.click(
      within(await screen.findByLabelText("Food category settings")).getByRole("button", {
        name: /delete food category/i,
      }),
    )

    const dialog = await screen.findByRole("dialog", {
      name: "Delete this category?",
    })
    await user.click(within(dialog).getByRole("button", { name: /^delete$/i }))

    expect(await screen.findByText("Failed to delete category.")).toBeInTheDocument()
    expect(screen.getByRole("dialog", { name: "Delete this category?" })).toBeInTheDocument()
    expect(await screen.findByLabelText("Food category settings")).toBeInTheDocument()
  })

  test("カテゴリ設定取得中は loading を表示する", async () => {
    server.resetHandlers(...createCategorySettingsHandlers({ durationOrMode: "infinite" }))

    await renderCategorySettingsList(<Default />)

    expect(await screen.findByLabelText("loading category settings")).toBeInTheDocument()
  })

  test("カテゴリ設定取得失敗時は error を表示する", async () => {
    server.resetHandlers(...createCategorySettingsHandlers({ error: true }))

    await renderCategorySettingsList(<Default />)

    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load categories.")
  })

  test("カテゴリがない場合は empty を表示する", async () => {
    server.resetHandlers(...createCategorySettingsHandlers({ response: [] }))

    await renderCategorySettingsList(<Default />)

    expect(await screen.findByText("No categories.")).toBeInTheDocument()
  })
})

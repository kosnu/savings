import { beforeEach, describe, expect, test } from "vite-plus/test"

import settings from "../../../../../../../docs/harness/contracts/categories/settings.json"
import { createCategorySettingsHandlers } from "../../../../test/msw/handlers/categorySettings"
import { server } from "../../../../test/msw/server"
import { render, screen, waitFor, within } from "../../../../test/test-utils"
import { DeleteCategoryModal } from "./DeleteCategoryModal"

const category = {
  id: 10,
  name: "Food",
}

describe("DeleteCategoryModal", () => {
  beforeEach(() => {
    server.resetHandlers(...createCategorySettingsHandlers())
  })

  test("削除確認ダイアログを表示する", async () => {
    const { user } = render(<DeleteCategoryModal category={{ ...category, emoji: "🍽️" }} />)

    await user.click(await screen.findByRole("button", { name: "Delete Food category" }))

    const dialog = await screen.findByRole("dialog", {
      name: "Delete this category?",
    })
    expect(within(dialog).getByText("🍽️ Food")).toBeInTheDocument()
    expect(
      within(dialog).getByText(
        "Payments keep their records, but this category and its budget will no longer be available.",
      ),
    ).toBeInTheDocument()
  })

  test.each(settings.delete)("$name", async ({ given, then }) => {
    server.resetHandlers(
      ...createCategorySettingsHandlers({ delete: { error: given.deletionFailed } }),
    )
    const { user } = render(<DeleteCategoryModal category={category} />)

    await user.click(await screen.findByRole("button", { name: "Delete Food category" }))
    const dialog = await screen.findByRole("dialog", {
      name: "Delete this category?",
    })
    await user.click(within(dialog).getByRole("button", { name: /^delete$/i }))

    expect(await screen.findByText(then.message)).toBeInTheDocument()
    await waitFor(() => {
      const openDialog = screen.queryByRole("dialog", { name: "Delete this category?" })
      expect(openDialog !== null).toBe(then.dialogOpen)
    })
  })

  test("カテゴリ未選択時はDeleteを無効化する", async () => {
    const { user } = render(<DeleteCategoryModal category={null} />)

    await user.click(await screen.findByRole("button", { name: "Delete category" }))
    const dialog = await screen.findByRole("dialog", {
      name: "Delete this category?",
    })

    expect(within(dialog).getByText("Category not found.")).toBeInTheDocument()
    expect(within(dialog).getByRole("button", { name: /^delete$/i })).toBeDisabled()
  })
})

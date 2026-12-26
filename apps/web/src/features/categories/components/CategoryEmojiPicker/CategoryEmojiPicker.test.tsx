import { composeStories } from "@storybook/react-vite"
import { expect, test } from "vite-plus/test"

import { createEmojiHandlers } from "../../../../test/msw/handlers/emoji"
import { server } from "../../../../test/msw/server"
import { render, screen, waitFor, within } from "../../../../test/test-utils"
import * as stories from "./CategoryEmojiPicker.stories"

const { Default, ErrorState } = composeStories(stories)

test("アイコン欄への入力では開かず、ボタンで開いても検索欄にフォーカスしない", async () => {
  server.use(...createEmojiHandlers())
  const { user } = render(<Default />)
  const field = within(screen.getByRole("group", { name: "Icon" }))
  const input = field.getByRole("textbox", { name: "Icon" })
  const trigger = field.getByRole("button", { name: "Choose emoji" })
  await user.type(input, "🍽️")
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  await user.tab()
  expect(trigger).toHaveFocus()
  expect(trigger).toHaveAttribute("aria-expanded", "false")
  await user.keyboard("{Enter}")
  const dialog = await screen.findByRole("dialog", { name: "Emoji picker" })
  expect(trigger).toHaveAttribute("aria-expanded", "true")
  expect(trigger).toHaveAttribute("aria-controls", dialog.id)
  await within(dialog).findByRole("gridcell", { name: "Sushi" })
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Close Emoji picker" })).toHaveFocus(),
  )
  await user.tab({ shift: true })
  expect(screen.getByRole("searchbox")).toHaveFocus()
  await user.keyboard("{Escape}")
  await waitFor(() => expect(trigger).toHaveFocus())
  expect(trigger).toHaveAttribute("aria-expanded", "false")
  expect(input).toHaveValue("🍽️")
})

test("起動ボタンの下矢印で開き、直接入力に戻っても検索語でアイコンを上書きしない", async () => {
  server.use(...createEmojiHandlers())
  const { user } = render(<Default />)
  const input = screen.getByRole("textbox", { name: "Icon" })
  await user.click(input)
  await user.paste("🍜")
  await user.tab()
  await user.keyboard("{ArrowDown}")
  await user.type(await screen.findByRole("searchbox"), "sushi")
  await user.click(input)
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
  expect(input).toHaveFocus()
  expect(input).toHaveValue("🍜")
})

test("候補の取得失敗を検索結果と区別し、再試行して絵文字を選べる", async () => {
  const baseUrl = ErrorState.args.emojibaseUrl
  server.use(...createEmojiHandlers({ baseUrl, error: true }))
  const { user } = render(<ErrorState />)
  const trigger = screen.getByRole("button", { name: "Choose emoji" })
  await user.click(trigger)
  expect(await screen.findByRole("alert")).toHaveTextContent("Could not load emoji.")
  expect(screen.queryByText("No matching emoji.")).not.toBeInTheDocument()

  server.use(...createEmojiHandlers({ baseUrl }))
  const retry = screen.getByRole("button", { name: "Try again" })
  await waitFor(() => expect(retry).toHaveFocus())
  await user.click(retry)
  await waitFor(() => expect(screen.getByRole("searchbox")).toHaveFocus())
  await user.click(await screen.findByRole("gridcell", { name: "Sushi" }))
  expect(screen.getByRole("textbox", { name: "Icon" })).toHaveValue("🍣")
  await waitFor(() => expect(trigger).toHaveFocus())
})

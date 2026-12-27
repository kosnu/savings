import { composeStories } from "@storybook/react-vite"
import { expect, test } from "vite-plus/test"

import { createEmojiHandlers } from "../../../../test/msw/handlers/emoji"
import { server } from "../../../../test/msw/server"
import { render, screen, waitFor, within } from "../../../../test/test-utils"
import * as stories from "./CategoryEmojiPicker.stories"

const { Default, Selected, ErrorState } = composeStories(stories)

test("未設定では解除操作がなく、キーボードで開いても検索欄にフォーカスしない", async () => {
  server.use(...createEmojiHandlers())
  const { user } = render(<Default />)
  const trigger = screen.getByRole("button", { name: "Choose icon" })
  expect(trigger).not.toHaveTextContent("Not set")
  expect(trigger).toHaveAccessibleDescription("Not set")
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument()
  await user.tab()
  expect(trigger).toHaveFocus()
  expect(trigger).toHaveAttribute("aria-expanded", "false")
  await user.keyboard("{Enter}")
  const dialog = await screen.findByRole("dialog", { name: "Emoji picker" })
  expect(trigger).toHaveAttribute("aria-expanded", "true")
  expect(trigger).toHaveAttribute("aria-controls", dialog.id)
  expect(within(dialog).queryByRole("button", { name: "Clear icon" })).not.toBeInTheDocument()
  await within(dialog).findByRole("gridcell", { name: "Sushi" })
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Close Emoji picker" })).toHaveFocus(),
  )
  await user.tab({ shift: true })
  expect(screen.getByRole("searchbox")).toHaveFocus()
  await user.keyboard("{Escape}")
  await waitFor(() => expect(trigger).toHaveFocus())
  expect(trigger).toHaveAttribute("aria-expanded", "false")
  expect(trigger).toHaveAccessibleDescription("Not set")
})

test("設定済みのアイコンを解除すると閉じ、未設定に戻る", async () => {
  server.use(...createEmojiHandlers())
  const { user } = render(<Selected />)
  const trigger = screen.getByRole("button", { name: "Choose icon" })
  expect(trigger).toHaveAccessibleDescription("🍽️")
  await user.click(trigger)
  await user.click(await screen.findByRole("button", { name: "Clear icon" }))
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
  expect(trigger.textContent).toBe("")
  expect(trigger).toHaveAccessibleDescription("Not set")
  await waitFor(() => expect(trigger).toHaveFocus())
})

test("候補の取得失敗を検索結果と区別し、再試行して絵文字を選べる", async () => {
  const baseUrl = ErrorState.args.emojibaseUrl
  server.use(...createEmojiHandlers({ baseUrl, error: true }))
  const { user } = render(<ErrorState />)
  const trigger = screen.getByRole("button", { name: "Choose icon" })
  await user.click(trigger)
  expect(await screen.findByRole("alert")).toHaveTextContent("Could not load emoji.")
  expect(screen.queryByText("No matching emoji.")).not.toBeInTheDocument()

  server.use(...createEmojiHandlers({ baseUrl }))
  const retry = screen.getByRole("button", { name: "Try again" })
  await waitFor(() => expect(retry).toHaveFocus())
  await user.click(retry)
  await waitFor(() => expect(screen.getByRole("searchbox")).toHaveFocus())
  await user.click(await screen.findByRole("gridcell", { name: "Sushi" }))
  expect(trigger).toHaveTextContent("🍣")
  expect(trigger).toHaveAccessibleDescription("🍣")
  await waitFor(() => expect(trigger).toHaveFocus())
})

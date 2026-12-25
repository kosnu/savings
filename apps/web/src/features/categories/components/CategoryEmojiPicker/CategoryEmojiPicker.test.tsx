import { composeStories } from "@storybook/react-vite"
import { expect, test } from "vite-plus/test"

import { createEmojiHandlers } from "../../../../test/msw/handlers/emoji"
import { server } from "../../../../test/msw/server"
import { render, screen, waitFor } from "../../../../test/test-utils"
import * as stories from "./CategoryEmojiPicker.stories"

const { ErrorState } = composeStories(stories)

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
  expect(ErrorState.args.onSelect).toHaveBeenCalledWith("🍣")
  await waitFor(() => expect(trigger).toHaveFocus())
})

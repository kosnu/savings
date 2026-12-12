import { composeStories } from "@storybook/react-vite"
import { expect, test } from "vite-plus/test"

import { render, screen, waitFor } from "../../../test/test-utils"
import * as stories from "./ResponsiveOverlay.stories"

const { Closed } = composeStories(stories)

test("キーボードで開き、閉じるボタンから操作元に戻れる", async () => {
  const { user } = render(<Closed />)
  const trigger = screen.getByRole("button", { name: "Open form" })
  trigger.focus()
  await user.keyboard("{Enter}")
  const dialog = await screen.findByRole("dialog", { name: "Create payment" })
  expect(dialog).toHaveAccessibleDescription("Enter payment details.")
  const close = screen.getByRole("button", { name: "Close Create payment" })
  await waitFor(() => expect(close).toHaveFocus())
  await user.keyboard("{Enter}")
  await waitFor(() => {
    expect(dialog).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
  })
})

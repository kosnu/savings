import { composeStories } from "@storybook/react-vite"
import { expect, test } from "vite-plus/test"

import { render, screen, waitFor } from "../../../test/test-utils"
import * as stories from "./Select.stories"

const { Default } = composeStories(stories)

test("Escape と再クリックで選択を取り消し、外側を押すと操作先にフォーカスを移す", async () => {
  const { user } = render(
    <>
      <Default value="food" />
      <button type="button">次へ</button>
    </>,
  )
  const trigger = screen.getByRole("combobox", { name: "Category" })
  const outside = screen.getByRole("button", { name: "次へ" })
  const expectClosed = async () => {
    await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument())
    expect(trigger).toHaveTextContent("Food")
  }
  await user.tab()
  expect(trigger).toHaveFocus()
  await user.keyboard("{Enter}")
  await screen.findByRole("option", { name: "Transport" })
  await user.keyboard("{Escape}")
  await expectClosed()
  expect(trigger).toHaveFocus()
  await user.click(trigger)
  await screen.findByRole("option", { name: "Transport" })
  await user.click(trigger)
  await expectClosed()
  expect(trigger).toHaveFocus()
  await user.click(trigger)
  await screen.findByRole("option", { name: "Transport" })
  await user.click(outside)
  await expectClosed()
  expect(outside).toHaveFocus()
})

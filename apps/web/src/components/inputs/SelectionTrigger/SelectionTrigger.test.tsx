import { ChevronDownIcon } from "@radix-ui/react-icons"
import { composeStories } from "@storybook/react-vite"
import { expect, test } from "vite-plus/test"

import { render, screen, waitFor } from "../../../test/test-utils"
import * as stories from "./SelectionTrigger.stories"

const { Default, Suggestions } = composeStories(stories)

test("選択欄と候補ボタンには同じ装飾用の下向き矢印を表示する", () => {
  render(
    <>
      <ChevronDownIcon data-testid="chevron" />
      <Default />
      <Suggestions />
    </>,
  )
  const select = screen.getByRole("combobox", { name: "Category" })
  const suggestions = screen.getByRole("button", { name: "Toggle suggestions" })
  const chevron = screen.getByTestId("chevron").innerHTML
  for (const trigger of [select, suggestions]) {
    const icon = trigger.querySelector('[aria-hidden="true"] svg')
    expect(icon).toBeInTheDocument()
    expect(icon).toHaveProperty("innerHTML", chevron)
  }
})

test("Escape と再クリックで選択を取り消し、外側を押すと操作先にフォーカスを移す", async () => {
  const { user } = render(
    <>
      <Default />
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

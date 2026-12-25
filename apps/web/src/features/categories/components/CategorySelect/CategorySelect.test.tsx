import { composeStories } from "@storybook/react-vite"
import { describe, expect, test, vi } from "vite-plus/test"

import { Theme } from "../../../../providers/theme/ThemeProvider"
import { render, screen } from "../../../../test/test-utils"
import type { Category } from "../../../../types/category"
import { CategoryOption } from "./CategorySelect"
import * as stories from "./CategorySelect.stories"

const { Default, Empty, ErrorState, Filled, Loading } = composeStories(stories)

const renderWithTheme = (component: React.ReactElement) => {
  return render(<Theme>{component}</Theme>)
}

describe("CategorySelect", () => {
  test("空文字は None を選択値にする", () => {
    renderWithTheme(<Empty />)

    expect(screen.getByRole("combobox")).toHaveTextContent("None")
    expect(screen.getByRole("combobox")).toHaveAttribute("data-muted")
    expect(screen.queryByText("No category")).not.toBeInTheDocument()
  })

  test("none を選ぶと空文字へ変換して通知する", async () => {
    const handleChange = vi.fn()
    const { user } = renderWithTheme(<Filled onChange={handleChange} />)

    await user.click(screen.getByRole("combobox"))
    await user.click(await screen.findByRole("option", { name: /^none$/i }))

    expect(handleChange).toHaveBeenCalledWith("")
    expect(screen.getByRole("combobox")).toHaveTextContent("None")
    expect(screen.getByRole("combobox")).toHaveAttribute("data-muted")
    expect(screen.queryByText("No category")).not.toBeInTheDocument()
  })

  test("実在カテゴリ名 None と未選択状態の None を区別できる", async () => {
    const noneCategory: Category = {
      id: 999,
      bookId: 1,
      name: "None",
      createdDate: new Date(),
      updatedDate: new Date(),
    }
    const { user } = renderWithTheme(
      <Default items={[noneCategory]}>
        <CategoryOption category={noneCategory} />
      </Default>,
    )

    await user.click(screen.getByRole("combobox"))

    const noneOptions = await screen.findAllByRole("option", { name: /^none$/i })
    expect(noneOptions).toHaveLength(2)
    expect(noneOptions[0]).toHaveAttribute("data-muted")
    expect(noneOptions[1]).not.toHaveAttribute("data-muted")
    expect(screen.queryByText("No category")).not.toBeInTheDocument()
  })

  test("カテゴリ名と絵文字を表示し、選択値にはIDを使う", async () => {
    const category = {
      id: 10,
      bookId: 1,
      name: "食費",
      emoji: "🍽️",
      createdDate: new Date(),
      updatedDate: new Date(),
    }
    const onChange = vi.fn()
    const { user } = renderWithTheme(
      <Default items={[category]} onChange={onChange}>
        <CategoryOption category={category} />
      </Default>,
    )

    await user.click(screen.getByRole("combobox"))
    await user.click(await screen.findByRole("option", { name: "🍽️ 食費" }))
    expect(screen.getByRole("combobox")).toHaveTextContent("🍽️ 食費")
    expect(onChange).toHaveBeenCalledWith("10")
  })

  test("Default story では category option を展開できる", async () => {
    const { user } = renderWithTheme(<Default />)

    await user.click(screen.getByRole("combobox"))

    expect(await screen.findByRole("option", { name: /food/i })).toBeInTheDocument()
  })

  test("Filled story では選択済みラベルが表示される", () => {
    renderWithTheme(<Filled />)

    expect(screen.getByRole("combobox")).toHaveTextContent("Daily Necessities")
  })

  test("disabled prop で combobox を操作不可にする", () => {
    renderWithTheme(<Default disabled />)

    expect(screen.getByRole("combobox")).toBeDisabled()
  })

  test("Loading story では loading option を表示する", async () => {
    const { user } = renderWithTheme(<Loading />)

    await user.click(screen.getByRole("combobox"))

    expect(await screen.findByRole("option", { name: /loading/i })).toHaveAttribute(
      "aria-disabled",
      "true",
    )
  })

  test("ErrorState story では error option を表示する", async () => {
    const { user } = renderWithTheme(<ErrorState />)

    await user.click(screen.getByRole("combobox"))

    expect(await screen.findByRole("option", { name: /error/i })).toHaveAttribute(
      "aria-disabled",
      "true",
    )
  })
})

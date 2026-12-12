import { composeStories } from "@storybook/react-vite"
import { describe, expect, test } from "vite-plus/test"

import { render, screen, waitFor } from "../../../test/test-utils"
import * as stories from "./Snackbar.stories"

const { Default } = composeStories(stories)

describe("Snackbar", () => {
  test("open ボタンを押すと snackbar が表示される", async () => {
    const { user } = render(<Default />)

    await user.click(screen.getByRole("button", { name: "Open snackbar" }))

    expect(await screen.findByText("This is a message")).toBeInTheDocument()
  })

  test("info snackbar は中立色を使う", async () => {
    const { user } = render(<Default />)

    await user.click(screen.getByRole("button", { name: "Open snackbar" }))

    const message = await screen.findByText("This is a message")

    expect(message.closest("[data-accent-color]")).toHaveAttribute("data-accent-color", "gray")
  })

  test("通知の差し替え後は新しい内容と色を表示し、閉じる操作で消せる", async () => {
    const { user } = render(<Default />)
    await user.click(screen.getByRole("button", { name: "Open snackbar" }))
    await screen.findByText("This is a message")
    await user.click(screen.getByRole("button", { name: "Show error" }))
    const error = await screen.findByText("Could not save.")
    expect(error.closest("[data-accent-color]")).toHaveAttribute("data-accent-color", "red")
    expect(screen.queryByText("This is a message")).not.toBeInTheDocument()
    await user.keyboard("{F6}")
    await user.click(screen.getByRole("button", { name: /close snackbar/i }))
    await waitFor(() => expect(error).not.toBeInTheDocument())
  })
})

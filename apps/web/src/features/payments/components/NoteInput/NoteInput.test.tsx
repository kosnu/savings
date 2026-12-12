import { composeStories } from "@storybook/react-vite"
import { describe, expect, test } from "vite-plus/test"

import { payments } from "../../../../test/data/payments"
import { createPaymentHandlers } from "../../../../test/msw/handlers/payments"
import { server } from "../../../../test/msw/server"
import { render, screen, waitFor } from "../../../../test/test-utils"
import { mapPaymentToRow } from "../../../../test/utils/mapPaymentToRow"
import * as stories from "./NoteInput.stories"

const { Default, Filled } = composeStories(stories)

describe("NoteInput", () => {
  test("タップで上位5件を表示し、部分一致で圏外の候補も順位を保って表示する", async () => {
    const notes = ["Zoo Cafe", "Apple", "Cafe", "Deli", "Eel", "Tea Cafe", "Zoo Cafe"]
    const initialRows = notes.map((note, id) =>
      mapPaymentToRow({ ...payments[0], id, note, date: new Date(), amount: id, categoryId: id }),
    )
    server.use(...createPaymentHandlers({ initialRows }))
    const { user } = render(<Default />)
    const input = screen.getByRole("combobox")
    const labels = () => screen.getAllByRole("option").map((item) => item.textContent)
    await user.pointer({ keys: "[TouchA]", target: input })
    await screen.findByRole("listbox")
    expect(labels()).toEqual(["Zoo Cafe", "Apple", "Cafe", "Deli", "Eel"])
    await user.keyboard("cAf")
    expect(labels()).toEqual(["Zoo Cafe", "Cafe", "Tea Cafe"])
    await user.keyboard("{Escape}")
    expect(input).toHaveValue("cAf")
    expect(input).toHaveFocus()
    await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument())
  })

  test("ブックを切り替えた際にキャッシュから以前の候補を出さない", async () => {
    const row = mapPaymentToRow({ ...payments[0], date: new Date() })
    server.use(...createPaymentHandlers({ initialRows: [row] }))
    const { user, rerender } = render(<Default />)
    await user.click(screen.getByRole("combobox"))
    await screen.findByRole("option", { name: "コンビニ" })
    server.use(...createPaymentHandlers({ initialRows: [{ ...row, book_id: 2, note: "Lunch" }] }))
    rerender(<Default bookId={2} />)
    expect(screen.queryByRole("option", { name: "コンビニ" })).not.toBeInTheDocument()
    await screen.findByRole("option", { name: "Lunch" })
  })

  test("入力すると値が更新される", async () => {
    const { user } = render(<Default />)

    const input = screen.getByRole("combobox")
    await user.type(input, "This is a note")

    expect(input).toHaveValue("This is a note")
  })

  test("初期値を表示する", () => {
    render(<Filled />)

    expect(screen.getByRole("combobox")).toHaveValue("Existing note")
  })
})

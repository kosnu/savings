import { composeStories } from "@storybook/react-vite"
import { HttpResponse, http } from "msw"
import { beforeEach, describe, expect, test, vi } from "vite-plus/test"

import { payments } from "../../../../test/data/payments"
import { createPaymentHandlers } from "../../../../test/msw/handlers/payments"
import { server } from "../../../../test/msw/server"
import { render, screen, waitFor } from "../../../../test/test-utils"
import { mapPaymentToRow } from "../../../../test/utils/mapPaymentToRow"
import { PAYMENT_NOTE_MAX_LENGTH } from "../../paymentFormSchema"
import * as stories from "./NoteField.stories"

const { Default, EmptyNote } = composeStories(stories)
const PAYMENTS_REST_URL = "*/rest/v1/payments*"

describe("PaymentDetails NoteField", () => {
  beforeEach(() => {
    server.resetHandlers(...createPaymentHandlers())
  })

  test("Default story ではラベルとノートを表示する", () => {
    render(<Default />)

    expect(screen.getByText("Note")).toBeInTheDocument()
    expect(screen.getByText("コンビニ")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /edit note/i })).toBeInTheDocument()
  })

  test("EmptyNote story ではプレースホルダーを表示する", () => {
    render(<EmptyNote />)

    expect(screen.getByText("No note")).toBeInTheDocument()
  })

  test("編集ボタンを押すと入力欄を開く", async () => {
    const { user } = render(<Default />)

    await user.click(screen.getByRole("button", { name: /edit note/i }))

    expect(screen.getByRole("combobox", { name: /note/i })).toBeInTheDocument()
  })

  test("編集開始時の候補を Escape で閉じ、ボタンで再表示して選んだメモを保存時だけ更新する", async () => {
    const patch = vi.fn()
    server.use(
      ...createPaymentHandlers({
        initialRows: [mapPaymentToRow({ ...payments[0], date: new Date(), note: "Lunch" })],
      }),
    )
    server.use(
      http.patch(PAYMENTS_REST_URL, async ({ request }) => {
        patch(await request.json())
        return HttpResponse.json({ id: Default.args.paymentId })
      }),
    )

    const { user } = render(<Default />)
    await user.click(screen.getByRole("button", { name: /edit note/i }))
    const input = screen.getByRole("combobox", { name: "Note" })
    await screen.findByRole("option", { name: "Lunch" })
    await user.keyboard("{Escape}")
    expect(input).toHaveFocus()
    expect(input).toHaveValue("コンビニ")
    await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument())

    await user.click(screen.getByRole("button", { name: "Toggle note suggestions" }))
    await user.click(await screen.findByRole("option", { name: "Lunch" }))
    expect(input).toHaveValue("Lunch")
    expect(input).toHaveFocus()
    expect(patch).not.toHaveBeenCalled()
    await user.click(screen.getByRole("button", { name: /save note/i }))
    await waitFor(() => expect(input).not.toBeInTheDocument())
    expect(patch).toHaveBeenCalledExactlyOnceWith({ note: "Lunch" })
  })

  test("候補の取得に失敗しても空欄への変更を保存できる", async () => {
    const patch = vi.fn()
    server.use(...createPaymentHandlers({ get: { error: true } }))
    server.use(
      http.patch(PAYMENTS_REST_URL, async ({ request }) => {
        patch(await request.json())
        return HttpResponse.json({ id: Default.args.paymentId })
      }),
    )

    const { user } = render(<Default />)
    await user.click(screen.getByRole("button", { name: /edit note/i }))
    const input = screen.getByRole("combobox", { name: "Note" })
    await user.clear(input)
    await user.click(screen.getByRole("button", { name: /save note/i }))
    await waitFor(() => expect(input).not.toBeInTheDocument())
    expect(patch).toHaveBeenCalledExactlyOnceWith({ note: null })
  })

  test("Enter でノートを保存できる", async () => {
    const { user } = render(<Default />)

    await user.click(screen.getByRole("button", { name: /edit note/i }))
    const noteInput = screen.getByRole("combobox", { name: /note/i })
    await user.clear(noteInput)
    await user.type(noteInput, "ドラッグストア{Enter}")

    await waitFor(() => {
      expect(screen.queryByRole("combobox", { name: /note/i })).not.toBeInTheDocument()
    })
  })

  test("長すぎるメモは入力を保持し、修正すると保存できる", async () => {
    let updateRequested = false

    server.use(
      http.patch(PAYMENTS_REST_URL, () => {
        updateRequested = true
        return HttpResponse.json({ id: Default.args.paymentId })
      }),
    )

    const { user } = render(<Default />)

    await user.click(screen.getByRole("button", { name: /edit note/i }))
    const noteInput = screen.getByRole("combobox", { name: /note/i })
    await user.clear(noteInput)
    await user.type(noteInput, "a".repeat(PAYMENT_NOTE_MAX_LENGTH + 1))
    await user.click(screen.getByRole("button", { name: /save note/i }))

    expect(
      await screen.findByText(`Note must be ${PAYMENT_NOTE_MAX_LENGTH} characters or less`, {
        selector: "span",
      }),
    ).toBeInTheDocument()
    expect(screen.getByRole("combobox", { name: /note/i })).toBeInTheDocument()
    expect(updateRequested).toBe(false)
    expect(noteInput).toHaveValue("a".repeat(PAYMENT_NOTE_MAX_LENGTH + 1))

    await user.clear(noteInput)
    await user.type(noteInput, "Updated note")
    await user.click(screen.getByRole("button", { name: /save note/i }))
    await waitFor(() => expect(noteInput).not.toBeInTheDocument())
    expect(updateRequested).toBe(true)
  })

  test("編集中の Escape は編集だけ解除する", async () => {
    const { user } = render(<Default />)

    await user.click(screen.getByRole("button", { name: /edit note/i }))
    const noteInput = screen.getByRole("combobox", { name: /note/i })
    await user.clear(noteInput)
    await user.type(noteInput, "ドラッグストア")
    await user.keyboard("{Escape}")

    expect(screen.queryByRole("combobox", { name: /note/i })).not.toBeInTheDocument()
    expect(screen.getByText("コンビニ")).toBeInTheDocument()
  })

  test("保存失敗時は編集状態を維持してエラーを表示する", async () => {
    server.resetHandlers(
      ...createPaymentHandlers({
        update: { error: true },
      }),
    )

    const { user } = render(<Default />)

    await user.click(screen.getByRole("button", { name: /edit note/i }))
    const noteInput = screen.getByRole("combobox", { name: /note/i })
    await user.clear(noteInput)
    await user.type(noteInput, "ドラッグストア")
    await user.click(screen.getByRole("button", { name: /save note/i }))

    expect(
      await screen.findByText("Failed to update note.", { selector: "span" }),
    ).toBeInTheDocument()
    expect(screen.getByRole("combobox", { name: /note/i })).toBeInTheDocument()
  })

  test("保存中は入力欄と保存ボタンを操作不可にする", async () => {
    server.resetHandlers(
      ...createPaymentHandlers({
        update: { durationOrMode: 1000 },
      }),
    )

    const { user } = render(<Default />)

    await user.click(screen.getByRole("button", { name: /edit note/i }))
    const noteInput = screen.getByRole("combobox", { name: /note/i })
    await user.clear(noteInput)
    await user.type(noteInput, "ドラッグストア")
    const saveButton = screen.getByRole("button", { name: /save note/i })
    await user.click(saveButton)

    expect(noteInput).toBeDisabled()
    expect(screen.getByRole("button", { name: "Toggle note suggestions" })).toBeDisabled()
    expect(saveButton).toBeDisabled()
    expect(screen.getByLabelText("saving")).toBeInTheDocument()
  })

  test("未変更なら update を呼ばずに編集を閉じる", async () => {
    const onEditStart = vi.fn()
    const onEditEnd = vi.fn()
    const { user } = render(<Default onEditStart={onEditStart} onEditEnd={onEditEnd} />)

    await user.click(screen.getByRole("button", { name: /edit note/i }))
    await user.click(screen.getByRole("button", { name: /save note/i }))

    expect(screen.queryByRole("combobox", { name: /note/i })).not.toBeInTheDocument()
    expect(onEditStart).toHaveBeenCalledTimes(1)
    expect(onEditEnd).toHaveBeenCalledTimes(1)
  })

  test("Escape で編集を閉じると onEditEnd を呼ぶ", async () => {
    const onEditStart = vi.fn()
    const onEditEnd = vi.fn()
    const { user } = render(<Default onEditStart={onEditStart} onEditEnd={onEditEnd} />)

    await user.click(screen.getByRole("button", { name: /edit note/i }))
    await user.keyboard("{Escape}")

    expect(onEditStart).toHaveBeenCalledTimes(1)
    expect(onEditEnd).toHaveBeenCalledTimes(1)
  })
})

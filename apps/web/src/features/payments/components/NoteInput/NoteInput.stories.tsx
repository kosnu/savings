import type { Meta, StoryObj } from "@storybook/react-vite"
import { useState } from "react"
import { expect, fn, userEvent, within } from "storybook/test"

import { createPaymentHandlers } from "../../../../test/msw/handlers/payments"
import { NoteInput } from "./NoteInput"

const meta = {
  title: "Features/Payments/Components/NoteInput",
  component: NoteInput,
  args: { bookId: 1, value: "", onChange: fn() },
  parameters: {
    msw: { handlers: createPaymentHandlers() },
    mockingDate: new Date(2025, 5, 15),
    layout: "centered",
  },
  render: (args) => {
    const [note, setNote] = useState(args.value)

    return <NoteInput {...args} value={note} onChange={setNote} />
  },
} satisfies Meta<typeof NoteInput>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const Suggestions: Story = {
  play: async ({ canvas, canvasElement }) => {
    await userEvent.click(canvas.getByRole("combobox"))
    await within(canvasElement.ownerDocument.body).findByRole("option", { name: "コンビニ" })
  },
}

export const Loading: Story = {
  parameters: { msw: { handlers: createPaymentHandlers({ get: { durationOrMode: "infinite" } }) } },
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("combobox"))
  },
}

export const FetchError: Story = {
  parameters: { msw: { handlers: createPaymentHandlers({ get: { error: true } }) } },
  play: async ({ canvas }) => {
    const input = canvas.getByRole("combobox")
    await userEvent.type(input, "Manual")
    await expect(input).toHaveValue("Manual")
  },
}

export const Disabled: Story = { args: { disabled: true } }

export const Filled: Story = {
  args: {
    value: "Existing note",
  },
}

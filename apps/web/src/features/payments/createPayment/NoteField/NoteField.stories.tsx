import type { Meta, StoryObj } from "@storybook/react-vite"
import { useState } from "react"
import { fn } from "storybook/test"

import { createPaymentHandlers } from "../../../../test/msw/handlers/payments"
import { NoteField } from "./NoteField"

const meta = {
  title: "Features/Payments/CreatePayment/NoteField",
  component: NoteField,
  parameters: { msw: { handlers: createPaymentHandlers() } },
  args: { bookId: 1, value: "", onChange: fn() },
  render: (args) => {
    const [note, setNote] = useState(args.value)
    return <NoteField {...args} value={note} onChange={setNote} />
  },
} satisfies Meta<typeof NoteField>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const HasError: Story = {
  args: {
    error: true,
    messages: ["This field is required"],
  },
}

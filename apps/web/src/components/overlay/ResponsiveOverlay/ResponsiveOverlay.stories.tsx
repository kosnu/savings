import type { Meta, StoryObj } from "@storybook/react-vite"
import { useState } from "react"
import { fn } from "storybook/test"

import { ResponsiveOverlay } from "./ResponsiveOverlay"

const meta = {
  title: "Components/Overlay/ResponsiveOverlay",
  component: ResponsiveOverlay,
  args: {
    open: true,
    onOpenChange: fn(),
    title: "Create payment",
    trigger: <button type="button">Open form</button>,
    description: "Enter payment details.",
    children: <input aria-label="Note" />,
  },
  render: (args) => {
    const [open, setOpen] = useState(args.open)
    return (
      <ResponsiveOverlay
        {...args}
        open={open}
        onOpenChange={(value) => {
          setOpen(value)
          args.onOpenChange(value)
        }}
      />
    )
  },
} satisfies Meta<typeof ResponsiveOverlay>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const Closed: Story = { args: { open: false } }

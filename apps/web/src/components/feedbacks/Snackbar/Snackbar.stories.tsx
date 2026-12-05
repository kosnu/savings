import type { Meta, StoryObj } from "@storybook/react-vite"
import { useCallback, useState } from "react"
import { fn } from "storybook/test"

import { Button } from "../../buttons/ActionButton"
import { Snackbar } from "./Snackbar"

const meta = {
  title: "Components/Feedbacks/Snackbar",
  component: Snackbar,
  parameters: {
    layout: "centered",
  },
  argTypes: {},
  args: {
    open: true,
    onClose: fn(),
  },
  render: ({ onClose, ...args }) => {
    const [open, setOpen] = useState(false)

    const handleOpen = useCallback(() => {
      setOpen(true)
    }, [])

    const handleClose = useCallback(() => {
      setOpen(false)
      onClose()
    }, [onClose])

    return (
      <>
        <Button onClick={handleOpen}>Open snackbar</Button>
        <Snackbar {...args} open={open} onClose={handleClose} />
      </>
    )
  },
} satisfies Meta<typeof Snackbar>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  args: {
    message: "This is a message",
    type: "info",
  },
}

import { CalendarIcon } from "@radix-ui/react-icons"
import type { Meta, StoryObj } from "@storybook/react-vite"

import { TextField } from "./TextField"

const meta = {
  title: "Components/Inputs/TextField",
  component: TextField,
  parameters: { layout: "centered" },
  args: { "aria-label": "Name", placeholder: "Enter a name" },
} satisfies Meta<typeof TextField>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const Disabled: Story = {
  args: { defaultValue: "Savings", disabled: true },
}

export const WithLeadingIcon: Story = {
  args: {
    "aria-label": "Date",
    placeholder: "Choose a date",
    leadingIcon: <CalendarIcon width="18" height="18" />,
  },
}

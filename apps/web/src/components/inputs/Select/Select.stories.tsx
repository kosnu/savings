import type { Meta, StoryObj } from "@storybook/react-vite"
import { useState } from "react"

import { Select, SelectOption } from "./Select"

const meta = {
  title: "Components/Inputs/Select",
  component: Select,
  subcomponents: { SelectOption },
  parameters: { layout: "centered" },
  render: (args) => {
    const [value, setValue] = useState<string | null>(args.value)
    return <Select {...args} value={value} onValueChange={setValue} />
  },
  args: {
    value: null,
    "aria-label": "Category",
    placeholder: "Choose a category",
    items: [
      { value: "food", label: "Food" },
      { value: "transport", label: "Transport" },
    ],
  },
} satisfies Meta<typeof Select>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const Expanded: Story = { args: { defaultOpen: true, value: "food" } }
export const Disabled: Story = { args: { disabled: true } }

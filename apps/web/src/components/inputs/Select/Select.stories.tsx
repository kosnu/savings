import type { Meta, StoryObj } from "@storybook/react-vite"

import { Select } from "./Select"

const meta = {
  title: "Components/Inputs/Select",
  component: Select.Root,
  parameters: { layout: "centered" },
} satisfies Meta<typeof Select.Root>

export default meta
type Story = StoryObj<typeof meta>

const items = { food: "Food", transport: "Transport" }

export const Default: Story = {
  render: (args) => (
    <Select.Root items={items} {...args}>
      <Select.Trigger aria-label="Category" placeholder="Choose a category" />
      <Select.Content>
        <Select.Item value="food">{items.food}</Select.Item>
        <Select.Item value="transport">{items.transport}</Select.Item>
      </Select.Content>
    </Select.Root>
  ),
}
export const Expanded: Story = {
  ...Default,
  args: { defaultOpen: true, defaultValue: "food" },
}
export const Disabled: Story = { ...Default, args: { disabled: true } }

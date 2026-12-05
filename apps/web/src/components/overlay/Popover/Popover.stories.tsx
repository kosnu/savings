import type { Meta, StoryObj } from "@storybook/react-vite"

import { Popover } from "./Popover"

const meta = {
  title: "Components/Overlay/Popover",
  component: Popover.Root,
  parameters: { layout: "centered" },
} satisfies Meta<typeof Popover.Root>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  render: (args) => (
    <Popover.Root {...args}>
      <Popover.Trigger>Show help</Popover.Trigger>
      <Popover.Content aria-label="Budget help">
        <p>Only payments in the selected month are included.</p>
        <Popover.Close>Close</Popover.Close>
      </Popover.Content>
    </Popover.Root>
  ),
}
export const Open: Story = { ...Default, args: { defaultOpen: true } }

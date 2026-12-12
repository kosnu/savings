import { Popover } from "@base-ui/react/popover"
import type { Meta, StoryObj } from "@storybook/react-vite"

import { PopoverPanel } from "./PopoverPanel"

const meta = {
  title: "Components/Overlay/PopoverPanel",
  component: PopoverPanel,
  parameters: { layout: "centered" },
  args: {
    "aria-label": "Budget help",
    children: (
      <>
        <p>Only payments in the selected month are included.</p>
        <Popover.Close>Close</Popover.Close>
      </>
    ),
  },
  decorators: [
    (Story) => (
      <Popover.Root defaultOpen>
        <Popover.Trigger>Show help</Popover.Trigger>
        <Story />
      </Popover.Root>
    ),
  ],
} satisfies Meta<typeof PopoverPanel>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}

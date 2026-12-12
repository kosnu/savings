import { Dialog } from "@base-ui/react/dialog"
import type { Meta, StoryObj } from "@storybook/react-vite"

import { DialogPanel } from "./DialogPanel"

const meta = {
  title: "Components/Overlay/DialogPanel",
  component: DialogPanel,
  parameters: { layout: "centered" },
  args: {
    title: "Payment details",
    description: "Review this payment.",
    children: <Dialog.Close>Close</Dialog.Close>,
  },
  decorators: [
    (Story) => (
      <Dialog.Root defaultOpen>
        <Dialog.Trigger>Open dialog</Dialog.Trigger>
        <Story />
      </Dialog.Root>
    ),
  ],
} satisfies Meta<typeof DialogPanel>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}

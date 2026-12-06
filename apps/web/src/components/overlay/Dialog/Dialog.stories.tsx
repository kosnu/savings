import type { Meta, StoryObj } from "@storybook/react-vite"

import { Dialog } from "./Dialog"

const meta = {
  title: "Components/Overlay/Dialog",
  component: Dialog.Root,
  parameters: { layout: "centered" },
} satisfies Meta<typeof Dialog.Root>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  render: (args) => (
    <Dialog.Root {...args}>
      <Dialog.Trigger>Open dialog</Dialog.Trigger>
      <Dialog.Content>
        <Dialog.Title>Payment details</Dialog.Title>
        <Dialog.Description>Review this payment.</Dialog.Description>
        <Dialog.Close>Close</Dialog.Close>
      </Dialog.Content>
    </Dialog.Root>
  ),
}
export const Open: Story = { ...Default, args: { defaultOpen: true } }

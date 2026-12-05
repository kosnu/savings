import type { Meta, StoryObj } from "@storybook/react-vite"

import { Button, IconButton, Spinner } from "./ActionButton"

const meta = {
  title: "Components/Buttons/ActionButton",
  component: Button,
  parameters: { layout: "centered" },
} satisfies Meta<typeof Button>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = { args: { children: "Save" } }
export const Disabled: Story = { args: { children: "Save", disabled: true } }
export const Loading: Story = { args: { children: "Saving…", loading: true } }
export const IconOnly: Story = {
  render: () => <IconButton aria-label="Add">+</IconButton>,
}
export const BusyIndicator: Story = { render: () => <Spinner aria-label="Loading" /> }

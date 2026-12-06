import type { Meta, StoryObj } from "@storybook/react-vite"

import { Checkbox, Progress } from "./FormControls"

const meta = {
  title: "Components/Inputs/FormControls",
  component: Checkbox,
  parameters: { layout: "centered" },
} satisfies Meta<typeof Checkbox>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = { args: { "aria-label": "Enable reminders" } }
export const Checked: Story = { args: { ...Default.args, defaultChecked: true } }
export const Disabled: Story = { args: { ...Default.args, disabled: true } }
export const BudgetProgress: Story = {
  render: () => (
    <div style={{ width: "16rem" }}>
      <Progress value={60} aria-label="Monthly budget used" color="yellow" />
    </div>
  ),
}

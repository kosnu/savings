import type { Meta, StoryObj } from "@storybook/react-vite"

import { Badge, Card, Separator, Skeleton } from "./Surface"

const meta = {
  title: "Components/Misc/Surface",
  component: Card,
  parameters: { layout: "centered" },
} satisfies Meta<typeof Card>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  render: () => (
    <Card>
      <Badge>Budget</Badge>
      <Separator />
    </Card>
  ),
}
export const Loading: Story = {
  render: () => (
    <Card>
      <Skeleton width="10rem" height="1rem" />
    </Card>
  ),
}

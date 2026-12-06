import type { Meta, StoryObj } from "@storybook/react-vite"

import { Badge, Callout, Card, Separator, Skeleton } from "./Surface"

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
      <Separator size="4" />
      <Callout.Root color="yellow">
        <Callout.Text>Approaching this month’s limit</Callout.Text>
      </Callout.Root>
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

import type { Meta, StoryObj } from "@storybook/react-vite"

import { Heading, Link, Text } from "./Typography"

const meta = {
  title: "Components/Misc/Typography",
  component: Text,
  parameters: { layout: "centered" },
} satisfies Meta<typeof Text>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  render: () => (
    <div>
      <Heading>Monthly spending</Heading>
      <Text as="p" color="gray">
        Track your payments by category.
      </Text>
      <Link href="#details">View details</Link>
    </div>
  ),
}

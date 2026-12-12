import type { Meta, StoryObj } from "@storybook/react-vite"

import { Container, Flex } from "./Layout"

const meta = {
  title: "Components/Layout/Layout",
  component: Container,
} satisfies Meta<typeof Container>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  args: {
    padded: true,
    children: (
      <Flex justify="between" gap="2">
        <span>Spent</span>
        <span>¥1,200</span>
      </Flex>
    ),
  },
}

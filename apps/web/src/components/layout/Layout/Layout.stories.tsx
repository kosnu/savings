import type { Meta, StoryObj } from "@storybook/react-vite"

import { Box, Container, Flex, Grid, Section } from "./Layout"

const meta = {
  title: "Components/Layout/Layout",
  component: Grid,
  parameters: { layout: "centered" },
} satisfies Meta<typeof Grid>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  render: () => (
    <Container>
      <Section>
        <Grid columns={{ initial: "1", sm: "2" }} gap="3">
          <Box>Income</Box>
          <Flex justify="between" gap="2">
            <span>Spent</span>
            <span>¥1,200</span>
          </Flex>
        </Grid>
      </Section>
    </Container>
  ),
}

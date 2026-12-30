import type { Meta, StoryObj } from "@storybook/react-vite"
import { userEvent, within } from "storybook/test"

import { createMcpConnectionHandlers } from "../../../../test/msw/handlers/mcpConnections"
import { ConnectedApps } from "./ConnectedApps"

const meta = {
  title: "Features/Profile/ConnectedApps",
  component: ConnectedApps,
  tags: ["visual-test"],
} satisfies Meta<typeof ConnectedApps>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  parameters: { msw: { handlers: createMcpConnectionHandlers() } },
  play: async ({ canvas }) => {
    await canvas.findByText("Test assistant")
  },
}
export const Empty: Story = {
  parameters: { msw: { handlers: createMcpConnectionHandlers({ records: [] }) } },
  play: async ({ canvas }) => {
    await canvas.findByText("No connected apps.")
  },
}
export const Loading: Story = {
  parameters: { msw: { handlers: createMcpConnectionHandlers({ loading: true }) } },
  play: async ({ canvas }) => {
    await canvas.findByLabelText("Loading")
  },
}
export const LoadError: Story = {
  parameters: { msw: { handlers: createMcpConnectionHandlers({ loadError: true }) } },
  play: async ({ canvas }) => {
    await canvas.findByRole("alert", {}, { timeout: 5000 })
  },
}
export const RevokeError: Story = {
  parameters: { msw: { handlers: createMcpConnectionHandlers({ revokeError: true }) } },
  play: async ({ canvas, canvasElement }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Disconnect Test assistant" }))
    const dialog = await within(canvasElement.ownerDocument.body).findByRole("dialog")
    await userEvent.click(within(dialog).getByRole("button", { name: "Disconnect" }))
    await within(dialog).findByRole("alert")
  },
}

export const Revoking: Story = {
  parameters: { msw: { handlers: createMcpConnectionHandlers({ revoking: true }) } },
  play: async ({ canvas, canvasElement }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Disconnect Test assistant" }))
    const dialog = await within(canvasElement.ownerDocument.body).findByRole("dialog")
    await userEvent.click(within(dialog).getByRole("button", { name: "Disconnect" }))
  },
}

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

export const Default: Story = { parameters: { msw: { handlers: createMcpConnectionHandlers() } } }
export const Empty: Story = {
  parameters: { msw: { handlers: createMcpConnectionHandlers({ records: [] }) } },
}
export const Loading: Story = {
  parameters: { msw: { handlers: createMcpConnectionHandlers({ loading: true }) } },
}
export const LoadError: Story = {
  parameters: { msw: { handlers: createMcpConnectionHandlers({ loadError: true }) } },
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

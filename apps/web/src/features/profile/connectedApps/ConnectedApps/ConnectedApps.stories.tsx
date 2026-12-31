import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, userEvent, waitFor, within } from "storybook/test"

import { storyViewport } from "../../../../test/helpers/storyViewport"
import { createMcpConnectionHandlers } from "../../../../test/msw/handlers/mcpConnections"
import { ConnectedApps } from "./ConnectedApps"

function parameters(options?: Parameters<typeof createMcpConnectionHandlers>[0]) {
  const createHandlers = () => createMcpConnectionHandlers(options)
  return { msw: { handlers: createHandlers() }, mcpConnectionHandlers: createHandlers }
}

const meta = {
  title: "Features/Profile/ConnectedApps",
  component: ConnectedApps,
  tags: ["visual-test"],
} satisfies Meta<typeof ConnectedApps>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  parameters: parameters(),
  play: async ({ canvas }) => {
    await canvas.findByText("Test assistant")
  },
}
export const Empty: Story = {
  parameters: parameters({ records: [] }),
  play: async ({ canvas }) => {
    await canvas.findByText("No connected apps.")
  },
}
export const Loading: Story = {
  parameters: parameters({ loading: true }),
  play: async ({ canvas }) => {
    await canvas.findByLabelText("Loading")
  },
}
export const LoadError: Story = {
  parameters: parameters({ loadError: true }),
  play: async ({ canvas }) => {
    await canvas.findByRole("alert", {}, { timeout: 5000 })
  },
}
export const RevokeError: Story = {
  parameters: parameters({ revokeError: true }),
  play: async ({ canvas, canvasElement }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Disconnect Test assistant" }))
    const dialog = await within(canvasElement.ownerDocument.body).findByRole("dialog")
    await userEvent.click(within(dialog).getByRole("button", { name: "Disconnect" }))
    await within(dialog).findByRole("alert")
    // エラー後に有効化されたボタンのフォーカス枠を画像比較時だけ固定する。
    if (import.meta.env.VITE_STORYBOOK_VISUAL_BROWSER) {
      const button = within(dialog).getByRole("button", { name: "Disconnect" })
      if (button === button.ownerDocument.activeElement) button.blur()
    }
  },
}

export const Revoking: Story = {
  parameters: parameters({ revoking: true }),
  play: async ({ canvas, canvasElement }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Disconnect Test assistant" }))
    const dialog = await within(canvasElement.ownerDocument.body).findByRole("dialog")
    await userEvent.click(within(dialog).getByRole("button", { name: "Disconnect" }))
  },
}

export const ConnectionGuide: Story = {
  parameters: parameters({ records: [] }),
  play: async ({ canvas, canvasElement }) => {
    await canvas.findByText("No connected apps.")
    await userEvent.click(canvas.getByRole("button", { name: "Connect an AI assistant" }))
    await within(canvasElement.ownerDocument.body).findByRole("dialog", {
      name: "Connect an AI assistant",
    })
  },
}

const mobileViewport = storyViewport(320, 568)
export const MobileConnectionGuide: Story = {
  ...mobileViewport,
  tags: ["!visual-test", "browser-test", "dimension-test"],
  parameters: { ...mobileViewport.parameters, ...parameters({ records: [] }) },
  play: async ({ canvas, canvasElement }) => {
    await canvas.findByText("No connected apps.")
    const trigger = canvas.getByRole("button", { name: "Connect an AI assistant" })
    await userEvent.click(trigger)
    const dialog = await within(canvasElement.ownerDocument.body).findByRole("dialog", {
      name: "Connect an AI assistant",
    })
    const close = within(dialog).getByRole("button", { name: "Close Connect an AI assistant" })
    const bounds = dialog.getBoundingClientRect()
    expect(bounds.width).toBe(window.innerWidth)
    expect(bounds.height).toBe(window.innerHeight)
    expect(close.getBoundingClientRect().top).toBeLessThan(
      within(dialog).getByRole("heading", { name: "Ask your AI assistant" }).getBoundingClientRect()
        .top,
    )
    expect(dialog.scrollWidth).toBeLessThanOrEqual(dialog.clientWidth)
    await userEvent.click(close)
    await waitFor(async () => {
      await expect(trigger).toHaveFocus()
    })
  },
}

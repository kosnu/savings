import type { Meta, StoryObj } from "@storybook/react-vite"
import { spyOn, userEvent, within } from "storybook/test"

import { McpConnectionGuide } from "./McpConnectionGuide"

const meta = {
  title: "Features/Profile/McpConnectionGuide",
  component: McpConnectionGuide,
} satisfies Meta<typeof McpConnectionGuide>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const Open: Story = {
  play: async ({ canvas, canvasElement }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Connect an AI assistant" }))
    await within(canvasElement.ownerDocument.body).findByRole("dialog", {
      name: "Connect an AI assistant",
    })
  },
}

export const CopyError: Story = {
  beforeEach: () => {
    const writeText = spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("Denied"))
    return () => writeText.mockRestore()
  },
  play: async ({ canvas, canvasElement }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Connect an AI assistant" }))
    const body = within(canvasElement.ownerDocument.body)
    const dialog = within(await body.findByRole("dialog", { name: "Connect an AI assistant" }))
    await userEvent.click(dialog.getByRole("button", { name: "Copy URL" }))
    await body.findByText("Could not copy the URL. Select and copy it manually.")
  },
}

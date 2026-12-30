import { composeStories } from "@storybook/react-vite"
import { HttpResponse, http } from "msw"
import { describe, expect, test } from "vite-plus/test"

import type { createMcpConnectionHandlers } from "../../../../test/msw/handlers/mcpConnections"
import { server } from "../../../../test/msw/server"
import { render, screen, waitFor, within } from "../../../../test/test-utils"
import * as stories from "./ConnectedApps.stories"

const { Default, Empty, LoadError, RevokeError } = composeStories(stories)

function resetHandlersForStory(story: typeof Default) {
  const createHandlers = story.parameters
    .mcpConnectionHandlers as typeof createMcpConnectionHandlers
  server.resetHandlers(...createHandlers())
}

describe("ConnectedApps", () => {
  test("連携先と許可範囲が表示され、解除のキャンセルで維持される", async () => {
    resetHandlersForStory(Default)
    const { user } = render(<Default />)
    expect(await screen.findByText("Test assistant")).toBeInTheDocument()
    expect(screen.getByText("Record individually approved payments")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Disconnect Test assistant" }))
    const dialog = await screen.findByRole("dialog")
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    expect(screen.getByText("Test assistant")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Disconnect Test assistant" }))
    await user.click(
      within(await screen.findByRole("dialog")).getByRole("button", { name: "Disconnect" }),
    )
    await waitFor(() => expect(screen.queryByText("Test assistant")).not.toBeInTheDocument())
    expect(screen.getByText("Other app")).toBeInTheDocument()
  })
  test("空の一覧と取得失敗を区別する", async () => {
    resetHandlersForStory(Empty)
    const { unmount } = render(<Empty />)
    expect(await screen.findByText("No connected apps.")).toBeInTheDocument()
    unmount()
    resetHandlersForStory(LoadError)
    render(<LoadError />)
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load connected apps.")
    expect(screen.queryByText("No connected apps.")).not.toBeInTheDocument()
  })
  test("解除に失敗した場合は対象を残して失敗を伝える", async () => {
    resetHandlersForStory(RevokeError)
    const { user } = render(<RevokeError />)
    await user.click(await screen.findByRole("button", { name: "Disconnect Test assistant" }))
    const dialog = await screen.findByRole("dialog")
    await user.click(within(dialog).getByRole("button", { name: "Disconnect" }))
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Could not confirm disconnection.",
    )
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }))
    expect(screen.getByText("Test assistant")).toBeInTheDocument()
  })
  test("解除中は操作を無効化し、解除後の一覧再取得失敗を成功扱いしない", async () => {
    resetHandlersForStory(Default)
    const { user } = render(<Default />)
    await user.click(await screen.findByRole("button", { name: "Disconnect Test assistant" }))
    const dialog = within(await screen.findByRole("dialog"))
    let resolveResponse!: () => void
    const response = new Promise<void>((resolve) => {
      resolveResponse = resolve
    })
    server.use(
      http.post("*/rest/v1/rpc/revoke_mcp_connection", async () => {
        await response
        return HttpResponse.json(true)
      }),
      http.post("*/rest/v1/rpc/list_mcp_connections", () =>
        HttpResponse.json({ message: "Load failed" }, { status: 500 }),
      ),
    )
    const button = dialog.getByRole("button", { name: "Disconnect" })
    await user.click(button)
    try {
      await waitFor(() => expect(button).toBeDisabled())
      expect(button).toHaveAttribute("aria-busy", "true")
    } finally {
      resolveResponse()
    }
    expect(await dialog.findByRole("alert")).toHaveTextContent("Could not confirm disconnection.")
    expect(screen.getByRole("dialog")).toBeInTheDocument()
  })
})

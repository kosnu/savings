import { describe, expect, test } from "vite-plus/test"

import { createMcpConnectionHandlers } from "../../../../test/msw/handlers/mcpConnections"
import { server } from "../../../../test/msw/server"
import { render, screen, waitFor, within } from "../../../../test/test-utils"
import { ConnectedApps } from "./ConnectedApps"

describe("ConnectedApps", () => {
  test("連携先と許可範囲が表示され、解除のキャンセルで維持される", async () => {
    server.use(...createMcpConnectionHandlers())
    const { user } = render(<ConnectedApps />)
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
    server.use(...createMcpConnectionHandlers({ records: [] }))
    const { unmount } = render(<ConnectedApps />)
    expect(await screen.findByText("No connected apps.")).toBeInTheDocument()
    unmount()
    server.use(...createMcpConnectionHandlers({ loadError: true }))
    render(<ConnectedApps />)
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load connected apps.")
    expect(screen.queryByText("No connected apps.")).not.toBeInTheDocument()
  })
  test("解除に失敗した場合は対象を残して失敗を伝える", async () => {
    server.use(...createMcpConnectionHandlers({ revokeError: true }))
    const { user } = render(<ConnectedApps />)
    await user.click(await screen.findByRole("button", { name: "Disconnect Test assistant" }))
    const dialog = await screen.findByRole("dialog")
    await user.click(within(dialog).getByRole("button", { name: "Disconnect" }))
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Could not confirm disconnection.",
    )
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }))
    expect(screen.getByText("Test assistant")).toBeInTheDocument()
  })
})

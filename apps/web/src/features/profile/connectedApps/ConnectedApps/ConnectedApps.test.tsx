import { composeStories } from "@storybook/react-vite"
import i18next from "i18next"
import { HttpResponse, http } from "msw"
import { describe, expect, test, vi } from "vite-plus/test"

import { createMcpConnectionHandlers } from "../../../../test/msw/handlers/mcpConnections"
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
  test("未連携でも接続手順を開けて、依頼文と公開URLをコピーできる", async () => {
    resetHandlersForStory(Empty)
    const { user } = render(<Empty />)
    await screen.findByText("No connected apps.")
    await user.click(screen.getByRole("button", { name: "Connect an AI assistant" }))
    const dialog = within(await screen.findByRole("dialog", { name: "Connect an AI assistant" }))
    const url = dialog.getByRole("textbox", { name: "Burneto connection URL" })
    expect(url).toHaveValue("https://pr-1234-burneto-mcp-dev.example.invalid/mcp")
    expect(url).toHaveAttribute("readonly")
    expect(dialog.getByText(/record payments and check your spending/)).toBeInTheDocument()
    const prompt =
      "Please connect to Burneto using this MCP server: https://pr-1234-burneto-mcp-dev.example.invalid/mcp"
    expect(dialog.getByText(prompt)).toBeInTheDocument()
    expect(dialog.getByRole("heading", { name: "Ask your AI assistant" })).toBeInTheDocument()
    expect(
      dialog.getByRole("heading", { name: "If you need to connect manually" }),
    ).toBeInTheDocument()
    expect(dialog.getByText(/connection settings \(MCP\)/)).toBeInTheDocument()
    expect(dialog.getByText(/Copy the URL above and add it/)).toBeInTheDocument()
    expect(dialog.getByText(/check what the app can access/)).toBeInTheDocument()
    const writeText = vi.spyOn(navigator.clipboard, "writeText")
    try {
      await user.click(dialog.getByRole("button", { name: "Copy message" }))
      expect(writeText).toHaveBeenCalledWith(prompt)
      expect(await screen.findByText("Message copied.")).toBeInTheDocument()
      writeText.mockRejectedValueOnce(new Error("Clipboard denied"))
      await user.click(dialog.getByRole("button", { name: "Copy message" }))
      expect(
        await screen.findByText("Could not copy the message. Select and copy it manually."),
      ).toBeInTheDocument()
      await user.click(dialog.getByRole("button", { name: "Copy URL" }))
      expect(writeText).toHaveBeenCalledWith("https://pr-1234-burneto-mcp-dev.example.invalid/mcp")
      expect(await screen.findByText("URL copied.")).toBeInTheDocument()
      writeText.mockRejectedValueOnce(new Error("Clipboard denied"))
      await user.click(dialog.getByRole("button", { name: "Copy URL" }))
      expect(
        await screen.findByText("Could not copy the URL. Select and copy it manually."),
      ).toBeInTheDocument()
      await user.click(dialog.getByRole("button", { name: "Close Connect an AI assistant" }))
      await waitFor(() =>
        expect(
          screen.queryByRole("dialog", { name: "Connect an AI assistant" }),
        ).not.toBeInTheDocument(),
      )
    } finally {
      writeText.mockRestore()
    }
  })

  test("連携済みでも日本語で接続方法を確認できる", async () => {
    await i18next.changeLanguage("ja")
    try {
      resetHandlersForStory(Default)
      const { user } = render(<Default />)
      await screen.findByText("Test assistant")
      await user.click(screen.getByRole("button", { name: "AIアシスタントと連携する" }))
      const dialog = within(await screen.findByRole("dialog", { name: "AIアシスタントと連携する" }))
      expect(dialog.getByRole("textbox", { name: "Burnetoの接続先URL" })).toHaveValue(
        "https://pr-1234-burneto-mcp-dev.example.invalid/mcp",
      )
      expect(dialog.getByText(/チャットで支払いを登録/)).toBeInTheDocument()
      const prompt =
        "Burnetoと連携してください。MCPの接続先URLは https://pr-1234-burneto-mcp-dev.example.invalid/mcp です。"
      expect(dialog.getByText(prompt)).toBeInTheDocument()
      const writeText = vi.spyOn(navigator.clipboard, "writeText")
      try {
        await user.click(dialog.getByRole("button", { name: "依頼文をコピー" }))
        expect(writeText).toHaveBeenCalledWith(prompt)
        expect(await screen.findByText("依頼文をコピーしました。")).toBeInTheDocument()
      } finally {
        writeText.mockRestore()
      }
      expect(dialog.getByText(/連携設定（MCP）を開きます/)).toBeInTheDocument()
      expect(dialog.getByText(/URLをコピーして、連携設定に追加/)).toBeInTheDocument()
      expect(dialog.getByText(/アプリに許可する内容を確認して連携/)).toBeInTheDocument()
    } finally {
      await i18next.changeLanguage("en")
    }
  })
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
  test("変更を許可した連携は新しいscopeを表示し解除可能なまま", async () => {
    server.resetHandlers(
      ...createMcpConnectionHandlers({
        records: [
          {
            grant_id: "update-only",
            client_name: "Update assistant",
            scopes: ["payments:update"],
            authorized_at: "2026-12-31T00:00:00Z",
          },
        ],
      }),
    )
    render(<Default />)
    expect(await screen.findByText("Change individually approved payments")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Disconnect Update assistant" })).toBeEnabled()
    await i18next.changeLanguage("ja")
    try {
      expect(await screen.findByText("個別に承認した支払いの変更")).toBeInTheDocument()
    } finally {
      await i18next.changeLanguage("en")
    }
  })
  test("削除を許可した連携の権限を表示し、解除操作へ進める", async () => {
    resetHandlersForStory(Default)
    server.use(
      http.post("*/rest/v1/rpc/list_mcp_connections", () =>
        HttpResponse.json([
          {
            grant_id: "grant-a",
            client_name: "Test assistant",
            scopes: ["household:read", "payments:delete"],
            authorized_at: "2026-12-30T00:00:00Z",
          },
        ]),
      ),
    )
    const { user } = render(<Default />)
    expect(await screen.findByText("Delete individually approved payments")).toBeInTheDocument()
    expect(screen.queryByText("Record individually approved payments")).not.toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Disconnect Test assistant" }))
    expect(await screen.findByRole("dialog")).toBeInTheDocument()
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

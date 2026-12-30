import {
  createMcpHandler,
  hostHeaderValidationResponse,
  localhostAllowedHostnames,
  McpServer,
  originValidationResponse,
} from "@modelcontextprotocol/server"

// 接続基盤のみ。認可が実装されるまで家計簿の機能やデータ接続を登録しない。
const handler = createMcpHandler(
  () => new McpServer({ name: "burneto", version: "0.0.0" }, { capabilities: { tools: {} } }),
  { legacy: "stateless" },
)

const allowedHostnames = [...localhostAllowedHostnames(), "burneto-mcp-dev.coursek8814.workers.dev"]

export default {
  async fetch(request: Request): Promise<Response> {
    if (new URL(request.url).pathname !== "/mcp") {
      return new Response("Not Found", { status: 404 })
    }

    const rejected =
      hostHeaderValidationResponse(request, allowedHostnames) ??
      originValidationResponse(request, allowedHostnames)
    if (rejected) return rejected

    return handler.fetch(request)
  },
}

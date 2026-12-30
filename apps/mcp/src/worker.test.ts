import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { describe, expect, it } from "vitest"

import worker from "./worker"

const endpoint = new URL("http://localhost:8787/mcp")

function connectClient(url = endpoint, mode: "legacy" | "auto" = "auto") {
  const client = new Client(
    { name: "burneto-test", version: "0.0.0" },
    { versionNegotiation: { mode } },
  )
  const transport = new StreamableHTTPClientTransport(url, {
    fetch: async (input, init) => {
      const request = new Request(input, init)
      request.headers.set("host", new URL(request.url).host)
      return worker.fetch(request)
    },
  })
  return { client, transport }
}

describe("MCP接続基盤", () => {
  it("初期化して機能一覧を取得し、切断後に再接続できる", async () => {
    for (const mode of ["legacy", "auto"] as const) {
      const { client, transport } = connectClient(endpoint, mode)
      try {
        await client.connect(transport)
        expect(client.getServerVersion()?.name).toBe("burneto")
        expect((await client.listTools()).tools).toEqual([])
      } finally {
        await client.close()
      }
    }
  })

  it("誤った接続先では初期化に失敗する", async () => {
    const { client, transport } = connectClient(new URL("/wrong", endpoint))
    try {
      await expect(client.connect(transport)).rejects.toThrow()
    } finally {
      await client.close()
    }
  })

  it("未認証のクライアントに家計簿機能を公開しない", async () => {
    const { client, transport } = connectClient()
    try {
      await client.connect(transport)
      expect((await client.listTools()).tools).toEqual([])
      expect(client.getServerCapabilities()?.resources).toBeUndefined()
      await expect(
        client.callTool({ name: "create_payment", arguments: { amount: 850 } }),
      ).rejects.toThrow("Tool create_payment not found")
    } finally {
      await client.close()
    }
  })

  it("許可されていないOriginとHostを拒否する", async () => {
    const badOrigin = new Request(endpoint, {
      headers: { host: endpoint.host, origin: "https://untrusted.example" },
    })
    expect((await worker.fetch(badOrigin)).status).toBe(403)

    const badHost = new Request(endpoint, { headers: { host: "untrusted.example" } })
    expect((await worker.fetch(badHost)).status).toBe(403)
  })
})

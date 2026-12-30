import assert from "node:assert/strict"

import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"

const [endpoint] = process.argv.slice(2)
if (!endpoint) throw new Error("MCP接続先URLを指定してください")

for (const mode of ["legacy", "auto"] as const) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const client = new Client(
      { name: "burneto-connection-check", version: "0.0.0" },
      { versionNegotiation: { mode } },
    )
    try {
      await client.connect(new StreamableHTTPClientTransport(new URL(endpoint)))
      assert.equal(client.getServerVersion()?.name, "burneto")
      assert.deepEqual((await client.listTools()).tools, [])
    } finally {
      await client.close()
    }
  }
}
console.log("MCP initialization, tools/list and reconnection passed")

import assert from "node:assert/strict"

import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"

const [endpoint] = process.argv.slice(2)
if (!endpoint) throw new Error("MCP接続先URLを指定してください")
const url = new URL(endpoint)
const unauthorized = await fetch(url)
assert.equal(unauthorized.status, 401)
const metadata = await fetch(new URL(`/.well-known/oauth-protected-resource${url.pathname}`, url))
assert.equal(metadata.status, 200)
const resourceMetadata: { resource: string } = await metadata.json()
assert.equal(resourceMetadata.resource, url.href)
const authorization = await fetch(new URL("/.well-known/oauth-authorization-server", url))
assert.equal(authorization.status, 200)
const authorizationMetadata: { issuer: string } = await authorization.json()
assert.equal(authorizationMetadata.issuer, url.origin)

const token = process.env.MCP_ACCESS_TOKEN
if (!token) {
  console.log(
    "OAuth discovery and unauthenticated rejection passed; authenticated connection not checked",
  )
} else {
  for (const mode of ["legacy", "auto"] as const) {
    const client = new Client(
      { name: "burneto-connection-check", version: "0.0.0" },
      { versionNegotiation: { mode } },
    )
    try {
      await client.connect(
        new StreamableHTTPClientTransport(url, {
          requestInit: { headers: { Authorization: `Bearer ${token}` } },
        }),
      )
      assert.equal(client.getServerVersion()?.name, "burneto")
      assert.ok(Array.isArray((await client.listTools()).tools))
    } finally {
      await client.close()
    }
  }
  console.log("Authenticated MCP initialization, tools/list and reconnection passed")
}

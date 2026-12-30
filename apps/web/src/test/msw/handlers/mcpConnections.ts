import { delay, HttpResponse, http } from "msw"
import * as z from "zod"

import type { McpConnection } from "../../../features/profile/connectedApps/mcpConnections"

export const mcpConnections: McpConnection[] = [
  {
    grant_id: "grant-a",
    client_name: "Test assistant",
    scopes: ["household:read", "payments:create"],
    authorized_at: "2026-12-30T00:00:00Z",
  },
  {
    grant_id: "grant-b",
    client_name: "Other app",
    scopes: ["household:read"],
    authorized_at: "2026-12-29T00:00:00Z",
  },
]

export function createMcpConnectionHandlers({
  records = mcpConnections,
  loadError = false,
  revokeError = false,
  loading = false,
  revoking = false,
} = {}) {
  let active = [...records]
  return [
    http.post("*/rest/v1/rpc/list_mcp_connections", async () => {
      if (loading) await delay("infinite")
      return loadError
        ? HttpResponse.json({ message: "Load failed" }, { status: 500 })
        : HttpResponse.json(active)
    }),
    http.post("*/rest/v1/rpc/revoke_mcp_connection", async ({ request }) => {
      if (revoking) await delay("infinite")
      if (revokeError) return HttpResponse.json({ message: "Revoke failed" }, { status: 500 })
      const body = z.object({ p_grant_id: z.string() }).parse(await request.json())
      if (!records.some((connection) => connection.grant_id === body.p_grant_id))
        return HttpResponse.json(false)
      active = active.filter((connection) => connection.grant_id !== body.p_grant_id)
      return HttpResponse.json(true)
    }),
  ]
}

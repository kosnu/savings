import * as z from "zod"

import { getSupabaseClient } from "../../../lib/supabase"

const connectionSchema = z.object({
  grant_id: z.string(),
  client_name: z.string(),
  scopes: z.array(
    z.enum(["household:read", "payments:create", "payments:update", "payments:delete"]),
  ),
  authorized_at: z.string(),
})
export type McpConnection = z.infer<typeof connectionSchema>

export async function fetchConnections(): Promise<McpConnection[]> {
  const { data, error } = await getSupabaseClient().rpc("list_mcp_connections")
  if (error) throw error
  return z.array(connectionSchema).parse(data)
}

export async function revokeConnection(grantId: string) {
  const { data, error } = await getSupabaseClient().rpc("revoke_mcp_connection", {
    p_grant_id: grantId,
  })
  if (error || data !== true) throw new Error("Connection could not be revoked")
}

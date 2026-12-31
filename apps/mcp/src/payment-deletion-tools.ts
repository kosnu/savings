import type { McpServer } from "@modelcontextprotocol/server"
import * as z from "zod"

import { accountClient, type AuthEnv, type AuthorizedSessionProps } from "./auth"
import { reportFailure } from "./monitoring"

const identifier = z.int().positive()
const operationIdentifier = z.uuid()
const deletionInput = z.object({
  bookId: identifier.describe("Book ID"),
  paymentId: identifier.describe("ID of the single payment to delete"),
})
const preparedOutput = z.object({
  operationId: operationIdentifier,
  expiresAt: z.iso.datetime({ offset: true }),
  bookId: identifier,
  bookName: z.string(),
  payment: z.object({
    id: identifier,
    date: z.string(),
    amount: z.number(),
    categoryId: identifier.nullable(),
    categoryName: z.string().nullable(),
    note: z.string().nullable(),
  }),
})

function success<T extends Record<string, unknown>>(data: T) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data) }],
    structuredContent: data,
  }
}
function failure(message: string, unexpected = true) {
  if (unexpected) reportFailure("payment")
  return { isError: true, content: [{ type: "text" as const, text: message }] }
}

export function registerPaymentDeletionTools(
  server: McpServer,
  env: AuthEnv,
  session: AuthorizedSessionProps,
) {
  const supabase = accountClient(env, session.accessToken)
  server.registerTool(
    "prepare_payment_deletion",
    {
      title: "Prepare payment deletion",
      description:
        "Prepare deletion of one specified payment without deleting it. Use the returned payment details to identify the exact target; clarify any ambiguity before proceeding. The user must explicitly authorize deletion of that payment in the conversation. If already authorized for these exact details, do not ask again. If the displayed details differ from the previously approved payment, obtain new approval. Use the same operation ID, book ID and payment ID with delete_payment.",
      inputSchema: deletionInput,
      outputSchema: preparedOutput,
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    },
    async ({ bookId, paymentId }) => {
      const { data, error } = await supabase.rpc("prepare_mcp_payment_deletion", {
        p_grant_id: session.grantId,
        p_book_id: bookId,
        p_payment_id: paymentId,
      })
      const result = preparedOutput.safeParse(data)
      if (
        error ||
        !result.success ||
        result.data.bookId !== bookId ||
        result.data.payment.id !== paymentId
      )
        return failure(
          "Unable to prepare deletion. Check the payment, book and connection permissions.",
          error?.code !== "22023" && error?.code !== "42501",
        )
      return success(result.data)
    },
  )
  server.registerTool(
    "delete_payment",
    {
      title: "Delete approved payment",
      description:
        "Permanently delete exactly one payment the user has explicitly authorized for deletion in the conversation. Supply the unchanged operation ID, book ID and payment ID from prepare_payment_deletion. If the payment changed, show the new details and obtain approval before deleting. On a lost response, retry the same operation ID and target, never prepare a new operation as a retry.",
      inputSchema: deletionInput.extend({ operationId: operationIdentifier }),
      outputSchema: z.object({ paymentId: identifier }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ operationId, bookId, paymentId }) => {
      const { data, error } = await supabase.rpc("confirm_mcp_payment_deletion", {
        p_grant_id: session.grantId,
        p_operation_id: operationId,
        p_book_id: bookId,
        p_payment_id: paymentId,
      })
      if (error?.code === "22023")
        return failure(
          "Deletion confirmation is invalid, expired or the payment changed or is unavailable. Check the payment and obtain new approval before deleting.",
          false,
        )
      if (error?.code === "42501")
        return failure("The book or connection is no longer available.", false)
      if (error || data !== paymentId)
        return failure(
          "Unable to confirm the deletion result. Retry the same operation ID and target; do not create a new operation.",
        )
      return success({ paymentId })
    },
  )
  server.registerTool(
    "cancel_payment_deletion",
    {
      title: "Cancel prepared payment deletion",
      description: "Discard a pending deletion when the user cancels. Does not delete a payment.",
      inputSchema: z.object({ operationId: operationIdentifier }),
      outputSchema: z.object({ cancelled: z.boolean() }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ operationId }) => {
      const { data, error } = await supabase.rpc("cancel_mcp_payment_deletion", {
        p_grant_id: session.grantId,
        p_operation_id: operationId,
      })
      if (error || typeof data !== "boolean")
        return failure("Unable to cancel the deletion preparation.", error?.code !== "42501")
      return success({ cancelled: data })
    },
  )
}

import type { McpServer } from "@modelcontextprotocol/server"
import * as z from "zod"

import { accountClient, type AuthEnv, type AuthorizedSessionProps } from "./auth"
import { failure, paymentInput, success } from "./payment-tools"

const identifier = z.int().positive()
const operationIdentifier = z.uuid()
const changesSchema = paymentInput
  .pick({ date: true, amount: true, categoryId: true, note: true })
  .partial()
  .strict()
  .refine((changes) => Object.values(changes).some((value) => value !== undefined), {
    message: "At least one payment field must be changed",
  })
const updateInput = z.strictObject({
  bookId: identifier.describe("Book ID"),
  paymentId: identifier.describe("The single payment ID returned by search_payments"),
  changes: changesSchema.describe(
    "Only fields the user wants to change; omit unchanged fields. Null clears category or note.",
  ),
})
const paymentSnapshot = z.object({
  date: z.iso.date(),
  amount: z.number(),
  categoryId: identifier.nullable(),
  note: z.string().nullable(),
})
const prepared = z.object({
  operation_id: operationIdentifier,
  expires_at: z.iso.datetime({ offset: true }),
  book_name: z.string(),
  before: paymentSnapshot,
  after: paymentSnapshot,
  before_category_name: z.string().nullable(),
  after_category_name: z.string().nullable(),
})
const preparedOutput = updateInput.extend({
  operationId: operationIdentifier,
  expiresAt: z.string(),
  bookName: z.string(),
  before: paymentSnapshot.extend({ categoryName: z.string().nullable() }),
  after: paymentSnapshot.extend({ categoryName: z.string().nullable() }),
})

function updateArgs(input: z.infer<typeof updateInput>) {
  const { bookId, paymentId, changes } = input
  const normalized = { ...changes }
  if (normalized.note === "") normalized.note = null
  return { p_book_id: bookId, p_payment_id: paymentId, p_changes: normalized }
}

export function registerPaymentUpdateTools(
  server: McpServer,
  env: AuthEnv,
  session: AuthorizedSessionProps,
) {
  const supabase = accountClient(env, session.accessToken)
  server.registerTool(
    "prepare_payment_update",
    {
      title: "Prepare payment change",
      description:
        "Prepare a change to exactly one existing payment without modifying it. Identify the intended payment (for example by search_payments); never guess between ambiguous matches. Use only fields the user wants to change. Show the before and after details when needed; if the user has already approved those exact details, do not ask again. Pass the operation ID, same payment and book IDs and unchanged changes to update_payment.",
      inputSchema: updateInput,
      outputSchema: preparedOutput,
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    },
    async (input) => {
      const args = updateArgs(input)
      const { data, error } = await supabase.rpc("prepare_mcp_payment_update", {
        p_grant_id: session.grantId,
        ...args,
      })
      const result = prepared.safeParse(data)
      if (error || !result.success)
        return failure(
          "Unable to prepare payment change. Check the payment, book, category and connection permissions.",
          error?.code !== "22023" && error?.code !== "42501",
        )
      return success({
        bookId: input.bookId,
        paymentId: input.paymentId,
        changes: args.p_changes,
        operationId: result.data.operation_id,
        expiresAt: result.data.expires_at,
        bookName: result.data.book_name,
        before: { ...result.data.before, categoryName: result.data.before_category_name },
        after: { ...result.data.after, categoryName: result.data.after_category_name },
      })
    },
  )
  server.registerTool(
    "update_payment",
    {
      title: "Apply approved payment change",
      description:
        "Apply exactly one payment change the user has authorized in the conversation. Use the operation ID, exact payment and book IDs and unchanged changes from prepare_payment_update. If the user already authorized those details, do not ask again. If the payment has changed since preparation, prepare again and verify the new details. On a lost response retry with the same operation ID and details; never prepare a new operation as a retry.",
      inputSchema: updateInput.extend({ operationId: operationIdentifier }),
      outputSchema: z.object({ paymentId: identifier }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ operationId, ...input }) => {
      const { data, error } = await supabase.rpc("confirm_mcp_payment_update", {
        p_grant_id: session.grantId,
        p_operation_id: operationId,
        ...updateArgs(input),
      })
      if (error?.code === "22023")
        return failure(
          "Payment confirmation is invalid, expired or the payment has changed. Prepare again and verify the intended change.",
          false,
        )
      if (error?.code === "42501")
        return failure("The payment, book, category or connection is no longer available.", false)
      if (error || data !== input.paymentId)
        return failure(
          "Unable to confirm the payment change. Retry the same operation ID and details; do not create a new operation.",
        )
      return success({ paymentId: input.paymentId })
    },
  )
  server.registerTool(
    "cancel_payment_update",
    {
      title: "Cancel prepared payment change",
      description: "Discard an unapplied payment change. Does not change an existing payment.",
      inputSchema: z.strictObject({ operationId: operationIdentifier }),
      outputSchema: z.object({ cancelled: z.boolean() }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ operationId }) => {
      const { data, error } = await supabase.rpc("cancel_mcp_payment_update", {
        p_grant_id: session.grantId,
        p_operation_id: operationId,
      })
      if (error || typeof data !== "boolean")
        return failure("Unable to cancel the payment change preparation.", error?.code !== "42501")
      return success({ cancelled: data })
    },
  )
}

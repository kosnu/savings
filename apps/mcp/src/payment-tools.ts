import type { McpServer } from "@modelcontextprotocol/server"
import * as z from "zod"

import { amountFieldSchema } from "../../web/src/domain/amount"
import { MAX_DATE_ONLY, MIN_DATE_ONLY } from "../../web/src/domain/date"
import { noteFieldSchema } from "../../web/src/features/payments/paymentFormSchema"
import { accountClient, type AuthEnv, type AuthorizedSessionProps } from "./auth"
import { reportFailure } from "./monitoring"

const identifier = z.int().positive()
const operationIdentifier = z.uuid()
export const paymentInput = z.object({
  bookId: identifier.describe("Book ID"),
  date: z.iso.date().refine((value) => value >= MIN_DATE_ONLY && value <= MAX_DATE_ONLY),
  amount: z
    .number()
    .refine(
      (value) => amountFieldSchema.safeParse(value).success && value <= 99_999_999,
      "Amount must be a non-negative integer within the supported range",
    ),
  categoryId: identifier.nullable().optional().describe("Category ID, or null if unclassified"),
  note: noteFieldSchema.nullable().optional(),
})
const prepared = z.object({
  operation_id: operationIdentifier,
  expires_at: z.iso.datetime({ offset: true }),
  book_name: z.string(),
  category_name: z.string().nullable(),
})
const paymentOutput = paymentInput.extend({
  categoryId: identifier.nullable(),
  note: noteFieldSchema.nullable(),
})
const preparedOutput = z.object({
  operationId: operationIdentifier,
  expiresAt: z.string(),
  bookName: z.string(),
  categoryName: z.string().nullable(),
  payment: paymentOutput,
})

export function success<T extends Record<string, unknown>>(data: T) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data) }],
    structuredContent: data,
  }
}
export function failure(message: string, unexpected = true) {
  if (unexpected) reportFailure("payment")
  return { isError: true, content: [{ type: "text" as const, text: message }] }
}
function normalizePayment(input: z.infer<typeof paymentInput>) {
  return {
    ...input,
    categoryId: input.categoryId ?? null,
    note: input.note === "" ? null : (input.note ?? null),
  }
}
function paymentArgs(payment: ReturnType<typeof normalizePayment>) {
  return {
    p_book_id: payment.bookId,
    p_date: payment.date,
    p_amount: payment.amount,
    p_category_id: payment.categoryId,
    p_note: payment.note,
  }
}

export function registerPaymentTools(
  server: McpServer,
  env: AuthEnv,
  session: AuthorizedSessionProps,
) {
  const supabase = accountClient(env, session.accessToken)
  server.registerTool(
    "prepare_payment",
    {
      title: "Prepare payment",
      description:
        "Prepare the exact payment details, without recording a payment. Show the details to the user when needed; if the user has already approved them in the chat, do not ask again. Use the returned operation ID and unchanged payment details with create_payment. A changed payment requires a new preparation.",
      inputSchema: paymentInput,
      outputSchema: preparedOutput,
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    },
    async (input) => {
      const payment = normalizePayment(input)
      const { data, error } = await supabase.rpc("prepare_mcp_payment", {
        p_grant_id: session.grantId,
        ...paymentArgs(payment),
      })
      const result = prepared.safeParse(data)
      if (error || !result.success)
        return failure(
          "Unable to prepare payment. Check the book, category and connection permissions.",
          error?.code !== "22023" && error?.code !== "42501",
        )
      return success({
        operationId: result.data.operation_id,
        expiresAt: result.data.expires_at,
        bookName: result.data.book_name,
        categoryName: result.data.category_name,
        payment,
      })
    },
  )
  server.registerTool(
    "create_payment",
    {
      title: "Record approved payment",
      description:
        "Record exactly one payment the user has approved in the conversation. Only call after the user has authorized those exact details; do not ask again if they already have. Supply the operation ID and exact payment details from prepare_payment. On a lost response, retry with the same operation ID and details, never prepare a new operation as a retry.",
      inputSchema: paymentInput.extend({ operationId: operationIdentifier }),
      outputSchema: z.object({ paymentId: identifier }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ operationId, ...input }) => {
      const payment = normalizePayment(input)
      const { data, error } = await supabase.rpc("confirm_mcp_payment", {
        p_grant_id: session.grantId,
        p_operation_id: operationId,
        ...paymentArgs(payment),
      })
      const result = identifier.safeParse(data)
      if (error?.code === "22023")
        return failure(
          "Payment confirmation is invalid, expired or changed. Prepare the details again before recording.",
          false,
        )
      if (error?.code === "42501")
        return failure("The book, category or connection is no longer available.", false)
      if (error || !result.success)
        return failure(
          "Unable to confirm the payment result. Retry the same operation ID and details; do not create a new operation.",
        )
      return success({ paymentId: result.data })
    },
  )
  server.registerTool(
    "cancel_payment",
    {
      title: "Cancel prepared payment",
      description:
        "Discard an unrecorded payment preparation when the user cancels. Does not delete an existing payment.",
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
      const { data, error } = await supabase.rpc("cancel_mcp_payment", {
        p_grant_id: session.grantId,
        p_operation_id: operationId,
      })
      if (error || typeof data !== "boolean")
        return failure("Unable to cancel the payment preparation.", error?.code !== "42501")
      return success({ cancelled: data })
    },
  )
}

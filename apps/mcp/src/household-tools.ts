import type { McpServer } from "@modelcontextprotocol/server"
import * as z from "zod"

import { isSelectableMonth, MAX_DATE_ONLY, MIN_DATE_ONLY } from "../../web/src/domain/date"
import { accountClient, type AuthEnv } from "./auth"
import { reportFailure } from "./monitoring"

const identifier = z.int().positive()
const book = z.object({ id: identifier, name: z.string() })
const category = z.object({ id: identifier, name: z.string(), emoji: z.string().nullable() })
const booksResult = z.object({ books: z.array(book) })
const categoriesResult = z.object({ book, categories: z.array(category) })
const bookWithCategories = book.extend({ categories: z.array(category) })
const targetMonth = z
  .string()
  .regex(/^\d{4}-\d{2}$/)
  .refine((value) => {
    const [year, month] = value.split("-").map(Number)
    return isSelectableMonth({ year, month })
  })
const monthlySummary = z.object({
  book,
  budgetStatus: z.enum(["unset", "none", "amount"]),
  budgetAmount: z.int().nonnegative().nullable(),
  totalExpenditures: z.int().nonnegative(),
  remainingAmount: z.int().nullable(),
})
const categorySummary = z.object({
  book,
  categories: z.array(
    z.object({
      categoryId: identifier.nullable(),
      categoryName: z.string().nullable(),
      categoryEmoji: z.string().nullable(),
      kind: z.enum(["category", "uncategorized"]),
      totalAmount: z.int().nonnegative(),
      budgetStatus: z.enum(["unset", "none", "amount"]),
      budgetAmount: z.int().nonnegative().nullable(),
      budgetDifference: z.int().nullable(),
    }),
  ),
})
const searchDate = z.iso.date().refine((value) => value >= MIN_DATE_ONLY && value <= MAX_DATE_ONLY)
const searchCursor = z.object({ date: searchDate, id: identifier })
const paymentSearchInput = z
  .object({
    bookId: identifier.describe("Book ID returned by list_books"),
    startDate: searchDate.describe("First payment date, inclusive (YYYY-MM-DD)"),
    endDate: searchDate.describe("Last payment date, inclusive (YYYY-MM-DD)"),
    categoryId: identifier
      .nullable()
      .optional()
      .describe("Omit for all categories, null for unclassified, or a category ID"),
    noteQuery: z
      .string()
      .trim()
      .min(1)
      .max(255)
      .optional()
      .describe("Literal case-insensitive substring of the payment note"),
    cursor: searchCursor
      .optional()
      .describe("Use nextCursor from the previous result with exactly the same filters"),
  })
  .refine(
    ({ startDate, endDate, cursor }) =>
      startDate <= endDate && (!cursor || (cursor.date >= startDate && cursor.date <= endDate)),
    "Invalid payment search period or cursor",
  )
const paymentSearchResult = z.object({
  book,
  payments: z
    .array(
      z.object({
        id: identifier,
        date: searchDate,
        amount: z.int().nonnegative(),
        categoryId: identifier.nullable(),
        categoryName: z.string().nullable(),
        note: z.string().nullable(),
      }),
    )
    .max(30),
  nextCursor: searchCursor.nullable(),
})
const readOnly = { readOnlyHint: true, destructiveHint: false, openWorldHint: false }

function success<T extends Record<string, unknown>>(data: T) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data) }],
    structuredContent: data,
  }
}

function failure(message: string, unexpected = true) {
  if (unexpected) reportFailure("household")
  return { isError: true, content: [{ type: "text" as const, text: message }] }
}

export function registerHouseholdTools(server: McpServer, env: AuthEnv, accessToken: string) {
  const supabase = accountClient(env, accessToken)
  server.registerTool(
    "list_books",
    {
      title: "List books",
      description:
        "List books the user can access. Use the returned ID to distinguish books with the same name.",
      inputSchema: z.object({}),
      outputSchema: booksResult,
      annotations: readOnly,
    },
    async () => {
      const { data, error } = await supabase.from("books").select("id,name").order("id")
      const result = booksResult.safeParse({ books: data })
      if (error || !result.success) return failure("Unable to retrieve books.")
      return success(result.data)
    },
  )
  server.registerTool(
    "list_categories",
    {
      title: "List categories",
      description:
        "List categories in a book the user can access. Supply a book ID from list_books.",
      inputSchema: z.object({ bookId: identifier.describe("Book ID returned by list_books") }),
      outputSchema: categoriesResult,
      annotations: readOnly,
    },
    async ({ bookId }) => {
      // 帳簿とカテゴリを同じ本人JWT・同じData APIリクエストで取得する。
      const { data, error } = await supabase
        .from("books")
        .select("id,name,categories(id,name,emoji)")
        .eq("id", bookId)
        .order("id", { referencedTable: "categories" })
        .maybeSingle()
      if (error) return failure("Unable to retrieve categories.")
      if (data === null) return failure("The book is not available.", false)
      const result = bookWithCategories.safeParse(data)
      if (!result.success) return failure("Unable to retrieve categories.")
      const { id, name, categories } = result.data
      return success({ book: { id, name }, categories })
    },
  )
  server.registerTool(
    "get_monthly_summary",
    {
      title: "Get monthly summary",
      description:
        "Get the applied budget, total spending and remaining amount in yen for a book and month. A negative remaining amount means over budget. Null means no budget, not zero. Specify the month as YYYY-MM in the user's intended local calendar.",
      inputSchema: z.object({
        bookId: identifier.describe("Book ID returned by list_books"),
        month: targetMonth.describe("Target month (YYYY-MM)"),
      }),
      outputSchema: monthlySummary.extend({ month: targetMonth }),
      annotations: readOnly,
    },
    async ({ bookId, month }) => {
      const { data, error } = await supabase.rpc("get_mcp_monthly_summary", {
        p_book_id: bookId,
        p_month: `${month}-01`,
      })
      if (error) return failure("Unable to retrieve the monthly summary.", error.code !== "42501")
      const result = monthlySummary.safeParse(data)
      if (!result.success) return failure("Unable to retrieve the monthly summary.")
      return success({ ...result.data, month })
    },
  )
  server.registerTool(
    "get_category_summary",
    {
      title: "Get category summary",
      description:
        "Get spending and applied budget in yen for every category of a book and month, including unclassified spending. A negative budget difference means over budget; null means no budget. Compare months by calling with different YYYY-MM values.",
      inputSchema: z.object({
        bookId: identifier.describe("Book ID returned by list_books"),
        month: targetMonth.describe("Target month (YYYY-MM)"),
      }),
      outputSchema: categorySummary.extend({ month: targetMonth }),
      annotations: readOnly,
    },
    async ({ bookId, month }) => {
      const { data, error } = await supabase.rpc("get_mcp_category_summary", {
        p_book_id: bookId,
        p_month: `${month}-01`,
      })
      if (error) return failure("Unable to retrieve the category summary.", error.code !== "42501")
      const result = categorySummary.safeParse(data)
      if (!result.success) return failure("Unable to retrieve the category summary.")
      return success({ ...result.data, month })
    },
  )
  server.registerTool(
    "search_payments",
    {
      title: "Search payments",
      description:
        "Search payment details in a book, using inclusive local calendar dates. Filter by category and/or a literal note substring. Returns up to 30 payments in descending date and ID order. If nextCursor is non-null, call again with that cursor and unchanged filters to retrieve the next page; null means no more results. Do not treat a partial page sequence as all spending.",
      inputSchema: paymentSearchInput,
      outputSchema: paymentSearchResult,
      annotations: readOnly,
    },
    async ({ bookId, startDate, endDate, categoryId, noteQuery, cursor }) => {
      const { data, error } = await supabase.rpc("search_mcp_payments", {
        p_book_id: bookId,
        p_start_date: startDate,
        p_end_date: endDate,
        p_category_id: categoryId ?? null,
        p_uncategorized: categoryId === null,
        p_note_query: noteQuery ?? null,
        p_before_date: cursor?.date ?? null,
        p_before_id: cursor?.id ?? null,
      })
      if (error?.code === "22023")
        return failure(
          "Invalid payment search conditions. Check the dates, category and cursor.",
          false,
        )
      if (error?.code === "42501") return failure("The book is not available.", false)
      const result = paymentSearchResult.safeParse(data)
      if (error || !result.success) return failure("Unable to retrieve payments.")
      return success(result.data)
    },
  )
}

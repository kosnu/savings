import type { McpServer } from "@modelcontextprotocol/server"
import * as z from "zod"

import { accountClient, type AuthEnv } from "./auth"

const identifier = z.int().positive()
const book = z.object({ id: identifier, name: z.string() })
const category = z.object({ id: identifier, name: z.string(), emoji: z.string().nullable() })
const booksResult = z.object({ books: z.array(book) })
const categoriesResult = z.object({ book, categories: z.array(category) })
const bookWithCategories = book.extend({ categories: z.array(category) })
const readOnly = { readOnlyHint: true, destructiveHint: false, openWorldHint: false }

function success<T extends Record<string, unknown>>(data: T) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data) }],
    structuredContent: data,
  }
}

function failure(message: string) {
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
      if (data === null) return failure("The book is not available.")
      const result = bookWithCategories.safeParse(data)
      if (!result.success) return failure("Unable to retrieve categories.")
      const { id, name, categories } = result.data
      return success({ book: { id, name }, categories })
    },
  )
}

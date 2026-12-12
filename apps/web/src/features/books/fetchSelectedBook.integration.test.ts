import { HttpResponse, http } from "msw"
import { beforeEach, describe, expect, it, vi } from "vite-plus/test"

import selection from "../../../../../docs/harness/contracts/books/selection.json"
import { createBookHandlers } from "../../test/msw/handlers/books"
import { server } from "../../test/msw/server"
import { supabaseTestClient } from "../../test/utils/createSupabaseTestClient"
import { fetchSelectedBook } from "./fetchSelectedBook"

vi.mock("../../lib/supabase", () => ({
  getSupabaseClient: () => supabaseTestClient,
}))

describe("fetchSelectedBook", () => {
  beforeEach(() => {
    server.resetHandlers(...createBookHandlers())
  })

  it.each(selection.examples)("$name", async ({ given, then }) => {
    server.use(
      http.get("*/rest/v1/book_members*", () =>
        HttpResponse.json({
          book_id: given.membershipBookId,
          is_default: given.isDefault,
          books: given.book,
        }),
      ),
    )
    if (then.selected === null) {
      await expect(fetchSelectedBook()).rejects.toThrow("Invalid selected book response")
    } else {
      await expect(fetchSelectedBook()).resolves.toEqual(then.selected)
    }
  })

  it("default membershipに絞り、必要なBook情報だけを取得する", async () => {
    let requestUrl: URL | undefined

    server.use(
      http.get("*/rest/v1/book_members*", ({ request }) => {
        requestUrl = new URL(request.url)
        return HttpResponse.json({
          book_id: 1,
          is_default: true,
          books: { id: 1, name: "Default Book" },
        })
      }),
    )

    await fetchSelectedBook()

    expect(requestUrl?.searchParams.get("is_default")).toBe("eq.true")
    const select = requestUrl?.searchParams.get("select")
    expect(select).toContain("book_id")
    expect(select).toContain("is_default")

    const booksSelect = select?.match(/books!book_members_book_id_fkey\(([^)]*)\)/)?.[1]
    expect(booksSelect).toContain("id")
    expect(booksSelect).toContain("name")
  })

  it("Supabaseがエラーを返した場合にthrowする", async () => {
    server.resetHandlers(...createBookHandlers({ error: true }))

    await expect(fetchSelectedBook()).rejects.toThrow("Failed to fetch current book.")
  })
})

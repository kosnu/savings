import { HttpResponse, http } from "msw"
import { expect, test } from "vite-plus/test"

import { server } from "../../test/msw/server"
import { fetchNoteSuggestions, getNoteSuggestionRange } from "./fetchNoteSuggestions"

test.each([
  [new Date(2026, 0, 15), "2025-07-15", "2026-01-15"],
  [new Date(2024, 7, 31), "2024-02-29", "2024-08-31"],
  [new Date(2022, 2, 1), "2022-01-01", "2022-03-01"],
  [new Date(2033, 0, 1), "2032-06-30", "2032-12-31"],
])("ローカル日付 %s までの半年を対応期間内に収める", (today, startDate, endDate) => {
  expect(getNoteSuggestionRange(today)).toEqual({ startDate, endDate })
})

const range = { startDate: "2025-12-15", endDate: "2026-06-15" }
const row = { book_id: 7, date: range.startDate, note: "Lunch", id: 1 }

test("ブックと支払い日の両端を指定し、ページをまたぐメモをまとめて頻度順・同数は昇順にする", async () => {
  const requests: URLSearchParams[] = []
  const pages = [
    [
      row,
      { ...row, id: 2, note: "Cafe" },
      { ...row, id: 3, note: null },
      { ...row, id: 4, note: "" },
    ],
    [
      { ...row, id: 5, note: "  " },
      { ...row, id: 6, note: "Bus" },
      { ...row, id: 7, date: range.endDate },
    ],
  ]
  server.use(
    http.get("*/rest/v1/payments", ({ request }) => {
      requests.push(new URL(request.url).searchParams)
      const page = pages.shift()
      return HttpResponse.json(page, {
        headers: { "Content-Range": requests.length === 1 ? "0-3/7" : "4-6/7" },
      })
    }),
  )

  await expect(fetchNoteSuggestions(7, range, new AbortController().signal)).resolves.toEqual([
    "Lunch",
    "Bus",
    "Cafe",
  ])
  expect(requests.map((params) => params.get("offset"))).toEqual(["0", "4"])
  for (const params of requests) {
    expect(params.get("book_id")).toBe("eq.7")
    expect(params.getAll("date")).toEqual(["gte.2025-12-15", "lte.2026-06-15"])
    expect(params.has("category_id")).toBe(false)
    expect(params.get("select")?.split(",").sort()).toEqual(["book_id", "date", "id", "note"])
    expect(params.get("order")).toBe("id.asc")
  }
})

test.each([
  { ...row, book_id: 8 },
  { ...row, date: "2025-12-14" },
  { ...row, date: "2026-06-16" },
  { ...row, note: 42 },
])("対象外または不正なメモを候補にしない %o", async (invalid) => {
  server.use(
    http.get("*/rest/v1/payments", () =>
      HttpResponse.json([invalid], { headers: { "Content-Range": "0-0/1" } }),
    ),
  )
  await expect(fetchNoteSuggestions(7, range, new AbortController().signal)).rejects.toThrow()
})

import { subMonths } from "date-fns"
import * as z from "zod"

import { clampDateToSupportedRange, toDateOnlyString } from "../../domain/date"
import { getSupabaseClient } from "../../lib/supabase"

const noteRows = z.array(
  z.object({
    id: z.number().int(),
    book_id: z.number().int(),
    date: z.iso.date(),
    note: z.string().nullable(),
  }),
)

export function getNoteSuggestionRange(today: Date) {
  const end = clampDateToSupportedRange(today)
  return {
    startDate: toDateOnlyString(clampDateToSupportedRange(subMonths(end, 6))),
    endDate: toDateOnlyString(end),
  }
}

export async function fetchNoteSuggestions(
  bookId: number,
  { startDate, endDate }: ReturnType<typeof getNoteSuggestionRange>,
  signal: AbortSignal,
): Promise<string[]> {
  const supabase = getSupabaseClient()
  const counts = new Map<string, number>()
  const ids = new Set<number>()
  const pageSize = 500
  let total: number | null = null

  while (total === null || ids.size < total) {
    const { data, count, error } = await supabase
      .from("payments")
      .select("id,book_id,date,note", { count: "exact" })
      .eq("book_id", bookId)
      .gte("date", startDate)
      .lte("date", endDate)
      .not("note", "is", null)
      .order("id")
      .range(ids.size, ids.size + pageSize - 1)
      .abortSignal(signal)

    if (error) throw error
    const rows = noteRows.parse(data)
    if (
      count === null ||
      (total !== null && total !== count) ||
      (count > 0 && rows.length === 0) ||
      ids.size + rows.length > count
    ) {
      throw new Error("Incomplete payment note response")
    }
    total = count
    for (const row of rows) {
      if (row.book_id !== bookId || row.date < startDate || row.date > endDate || ids.has(row.id)) {
        throw new Error("Invalid payment note response")
      }
      ids.add(row.id)
      if (row.note?.trim()) counts.set(row.note, (counts.get(row.note) ?? 0) + 1)
    }
  }

  return [...counts]
    .sort(([a, countA], [b, countB]) => countB - countA || (a < b ? -1 : a > b ? 1 : 0))
    .map(([note]) => note)
}

import { useQuery } from "@tanstack/react-query"

import { fetchNoteSuggestions, getNoteSuggestionRange } from "./fetchNoteSuggestions"
import { paymentQueryKeys } from "./queryKeys"

const SUGGESTION_LIMIT = 5

export function useNoteSuggestions(bookId: number, today: Date, search: string | null) {
  const range = getNoteSuggestionRange(today)
  const { data, isError } = useQuery({
    queryKey: paymentQueryKeys.noteSuggestions(bookId, range.startDate, range.endDate),
    queryFn: async ({ signal }) => fetchNoteSuggestions(bookId, range, signal),
    enabled: search !== null,
  })

  if (search === null || isError || !data) return []
  const keyword = search.trim().toLowerCase()
  return data.filter((note) => note.toLowerCase().includes(keyword)).slice(0, SUGGESTION_LIMIT)
}

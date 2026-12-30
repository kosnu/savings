import { useSuspenseInfiniteQuery } from "@tanstack/react-query"

import { useDateRange } from "../../../utils/useDateRange"
import { paymentQueryKeys } from "../queryKeys"
import { fetchPaymentPage, type PaymentCursor } from "./fetchPayments"

interface UsePaymentsOptions {
  cacheScope: string
  categoryId?: number | null
}

export function usePayments(bookId: number, { cacheScope, categoryId }: UsePaymentsOptions) {
  const { date, dateRange } = useDateRange()
  const query = useSuspenseInfiniteQuery({
    queryKey: paymentQueryKeys.list(bookId, cacheScope, date?.toISOString() ?? "all", categoryId),
    initialPageParam: null,
    queryFn: async ({ pageParam }: { pageParam: PaymentCursor | null }) =>
      fetchPaymentPage(bookId, dateRange, categoryId, pageParam),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    staleTime: 3000, // 3秒
  })

  return {
    data: query.data.pages.flatMap((page) => page.payments),
    hasNextPage: query.hasNextPage,
    isFetching: query.isFetching,
    isFetchingNextPage: query.isFetchingNextPage,
    isFetchNextPageError: query.isFetchNextPageError,
    fetchNextPage: query.fetchNextPage,
  }
}

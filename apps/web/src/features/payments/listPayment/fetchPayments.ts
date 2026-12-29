import { toDateOnlyString } from "../../../domain/date"
import { getSupabaseClient } from "../../../lib/supabase"
import type { Payment } from "../../../types/payment"
import { toPayment } from "../paymentResponseMappers"

export interface PaymentCursor {
  date: string
  id: number
}

interface FetchPaymentsOptions {
  categoryId?: number | null
  limit?: number
}

export async function fetchPayments(
  bookId: number,
  [startDate, endDate]: [Date | null, Date | null],
  { categoryId, limit }: FetchPaymentsOptions = {},
): Promise<Payment[]> {
  return (await fetchPaymentsResult(bookId, [startDate, endDate], { categoryId, limit })).payments
}

const pageSize = 30

export async function fetchPaymentPage(
  bookId: number,
  dateRange: [Date | null, Date | null],
  categoryId: number | null | undefined,
  cursor: PaymentCursor | null,
) {
  const { payments, count } = await fetchPaymentsResult(
    bookId,
    dateRange,
    { categoryId, limit: pageSize },
    cursor,
  )
  const last = payments[payments.length - 1]
  const hasMore = last && (count !== null ? payments.length < count : payments.length === pageSize)
  return {
    payments,
    nextCursor:
      hasMore && last.id !== undefined ? { date: toDateOnlyString(last.date), id: last.id } : null,
  }
}

async function fetchPaymentsResult(
  bookId: number,
  [startDate, endDate]: [Date | null, Date | null],
  { categoryId, limit }: FetchPaymentsOptions,
  cursor?: PaymentCursor | null,
) {
  const supabase = getSupabaseClient()
  let query = supabase
    .from("payments")
    .select(
      `
        id,
        note,
        amount,
        date,
        created_at,
        updated_at,
        book_id,
        category:categories!payments_category_id_fkey (
          id,
          name,
          emoji
        )
      `,
      cursor !== undefined ? { count: "exact" } : undefined,
    )
    .eq("book_id", bookId)
    .order("date", { ascending: false })
    .order("id", { ascending: false })

  if (startDate) {
    query = query.gte("date", toDateOnlyString(startDate))
  }
  if (endDate) {
    query = query.lte("date", toDateOnlyString(endDate))
  }
  if (typeof categoryId === "number") {
    query = query.eq("category_id", categoryId)
  }
  if (categoryId === null) {
    query = query.is("category_id", null)
  }

  if (cursor) {
    // 同日の明細も ID で境界を確定し、先頭側の追加・削除で取得位置がずれないようにする。
    query = query.or(`date.lt.${cursor.date},and(date.eq.${cursor.date},id.lt.${cursor.id})`)
  }

  if (limit !== undefined) {
    query = query.limit(limit)
  }

  const { data, error, count } = await query

  if (error) {
    throw error
  }

  const payments = (data ?? []).map(toPayment)
  if (payments.some((payment) => payment.bookId !== bookId)) {
    throw new Error("Invalid payments response")
  }

  return { payments, count }
}

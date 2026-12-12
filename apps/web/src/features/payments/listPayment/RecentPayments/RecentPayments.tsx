import { QueryErrorResetBoundary, useSuspenseQuery } from "@tanstack/react-query"
import { Suspense } from "react"
import { ErrorBoundary } from "react-error-boundary"
import { useTranslation } from "react-i18next"

import { Button } from "../../../../components/buttons/ActionButton"
import { Flex } from "../../../../components/layout/Layout"
import { Text } from "../../../../components/misc/Typography"
import { formatTargetMonthKey, toTargetMonth } from "../../../../domain/date"
import type { PaymentId } from "../../../../types/payment"
import { useDateRange } from "../../../../utils/useDateRange"
import { PaymentDetailsOverlay } from "../../paymentDetails/PaymentDetailsOverlay"
import { usePaymentDetailsState } from "../../paymentDetails/usePaymentDetailsState"
import { paymentQueryKeys } from "../../queryKeys"
import { fetchPayments } from "../fetchPayments"
import { PaymentCard } from "../PaymentCard"
import { PaymentItem } from "../PaymentItem"

interface RecentPaymentsProps {
  bookId: number
  cacheScope: string
}

const loadingPayments = [0, 1, 2, 3, 4].map((row) => <PaymentCard key={row} loading />)

export function RecentPayments({ bookId, cacheScope }: RecentPaymentsProps) {
  const { t } = useTranslation()
  const { date, dateRange } = useDateRange()
  const { open, selectedPaymentId, openPaymentDetails, onOpenChange } = usePaymentDetailsState("/")
  const monthKey = formatTargetMonthKey(toTargetMonth(date))

  return (
    <Flex asChild direction="column" gap="2">
      <section aria-label={t("payments.recent", { targetDate: date })}>
        <QueryErrorResetBoundary>
          {({ reset }) => (
            <ErrorBoundary
              onReset={reset}
              fallbackRender={({ resetErrorBoundary }) => (
                <Flex direction="column" gap="2" align="start">
                  <Text color="red" role="alert">
                    {t("payments.list.loadError")}
                  </Text>
                  <Button type="button" variant="soft" onClick={resetErrorBoundary}>
                    {t("common.retry")}
                  </Button>
                </Flex>
              )}
              resetKeys={[bookId, cacheScope, monthKey]}
            >
              <Suspense key={monthKey} fallback={loadingPayments}>
                <RecentPaymentsResolved
                  bookId={bookId}
                  cacheScope={cacheScope}
                  month={date}
                  monthKey={monthKey}
                  dateRange={dateRange}
                  onOpenPayment={openPaymentDetails}
                />
              </Suspense>
            </ErrorBoundary>
          )}
        </QueryErrorResetBoundary>
        <PaymentDetailsOverlay
          key={selectedPaymentId}
          bookId={bookId}
          open={open}
          paymentId={selectedPaymentId}
          onOpenChange={onOpenChange}
        />
      </section>
    </Flex>
  )
}

function RecentPaymentsResolved({
  bookId,
  cacheScope,
  month,
  monthKey,
  dateRange,
  onOpenPayment,
}: RecentPaymentsProps & {
  month: Date
  monthKey: string
  dateRange: [Date, Date]
  onOpenPayment: (paymentId: PaymentId, trigger: HTMLButtonElement) => void
}) {
  const { t } = useTranslation()
  const { data, error, isFetching } = useSuspenseQuery({
    queryKey: paymentQueryKeys.recent(bookId, cacheScope, monthKey),
    queryFn: async () => fetchPayments(bookId, dateRange, { limit: 5 }),
    staleTime: 3000,
  })

  if (data.length === 0) {
    if (isFetching) return loadingPayments
    if (error) throw error
    return <Text color="gray">{t("payments.recent.empty", { targetDate: month })}</Text>
  }

  return data.slice(0, 5).map((payment) => {
    if (payment.id === undefined) return null
    const paymentId = payment.id
    return (
      <PaymentItem
        key={payment.id}
        payment={payment}
        category={payment.category ?? null}
        onOpen={(trigger) => onOpenPayment(paymentId, trigger)}
      />
    )
  })
}

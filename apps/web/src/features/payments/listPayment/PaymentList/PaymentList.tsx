import { QueryErrorResetBoundary } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { memo, Suspense, useCallback, useRef, useState } from "react"
import { ErrorBoundary } from "react-error-boundary"
import { useTranslation } from "react-i18next"

import { Button } from "../../../../components/buttons/ActionButton"
import { Flex } from "../../../../components/layout/Layout"
import { Text } from "../../../../components/misc/Typography"
import type { PaymentId } from "../../../../types/payment"
import { useDateRange } from "../../../../utils/useDateRange"
import { PaymentDetailsOverlay } from "../../paymentDetails/PaymentDetailsOverlay"
import { usePaymentDetailsState } from "../../paymentDetails/usePaymentDetailsState"
import { PaymentCard } from "../PaymentCard"
import { PaymentItem } from "../PaymentItem"
import { useCategoryId } from "../useCategoryId"
import { usePayments } from "../usePayments"

interface PaymentListProps {
  bookId: number
  cacheScope?: string
}

const defaultPaymentListCacheScope = "default"

export const PaymentList = memo(function PaymentList({ bookId, cacheScope }: PaymentListProps) {
  const { t } = useTranslation()
  const categoryId = useCategoryId()
  const navigate = useNavigate({ from: "/payments" })
  const { date } = useDateRange()
  const normalizedCacheScope = cacheScope ?? defaultPaymentListCacheScope
  const selectionKey = JSON.stringify([
    bookId,
    normalizedCacheScope,
    date?.toISOString(),
    categoryId === undefined ? "all" : categoryId,
  ])
  const [selection, setSelection] = useState({ key: selectionKey, revision: 0 })
  if (selection.key !== selectionKey) {
    setSelection({ key: selectionKey, revision: selection.revision + 1 })
  }
  // 条件を戻した場合も以前の追加取得済みページを使わず、先頭から取得する。
  const currentCacheScope =
    selection.revision === 0
      ? normalizedCacheScope
      : `${normalizedCacheScope}-${selection.revision}`
  const listRef = useRef<HTMLDivElement>(null)
  const { open, selectedPaymentId, openPaymentDetails, onOpenChange } =
    usePaymentDetailsState("/payments")

  const handleClearCategory = useCallback(() => {
    void navigate({
      to: "/payments",
      search: (prev) => ({ ...prev, category: undefined }),
    })
  }, [navigate])

  return (
    <>
      <Flex
        ref={listRef}
        aria-label={t("payments.list.label")}
        direction="column"
        gap="2"
        tabIndex={-1}
      >
        {date ? (
          <QueryErrorResetBoundary>
            {({ reset }) => (
              <ErrorBoundary
                onReset={reset}
                resetKeys={[bookId, currentCacheScope, date.toISOString(), categoryId]}
                fallbackRender={({ resetErrorBoundary }) => (
                  <PaymentListError
                    onRetry={() => {
                      resetErrorBoundary()
                      listRef.current?.focus({ preventScroll: true })
                    }}
                  />
                )}
              >
                <Suspense fallback={<SkeltonItems />}>
                  <Items
                    bookId={bookId}
                    cacheScope={currentCacheScope}
                    categoryId={categoryId}
                    onOpenPayment={openPaymentDetails}
                    filtered={categoryId !== undefined}
                    onClearCategory={handleClearCategory}
                    onRetryFocus={() => listRef.current?.focus({ preventScroll: true })}
                  />
                </Suspense>
              </ErrorBoundary>
            )}
          </QueryErrorResetBoundary>
        ) : (
          <SkeltonItems />
        )}
      </Flex>
      <PaymentDetailsOverlay
        key={selectedPaymentId}
        bookId={bookId}
        open={open}
        paymentId={selectedPaymentId}
        onOpenChange={onOpenChange}
      />
    </>
  )
})

interface ItemsProps {
  bookId: number
  cacheScope: string
  categoryId?: number | null
  onOpenPayment: (paymentId: PaymentId, trigger: HTMLButtonElement) => void
  filtered: boolean
  onClearCategory: () => void
  onRetryFocus: () => void
}

const Items = memo(function Body({
  bookId,
  cacheScope,
  categoryId,
  onOpenPayment,
  filtered,
  onClearCategory,
  onRetryFocus,
}: ItemsProps) {
  const { t } = useTranslation()
  const { data, hasNextPage, isFetching, isFetchingNextPage, isFetchNextPageError, fetchNextPage } =
    usePayments(bookId, { cacheScope, categoryId })

  const observeEnd = useCallback(
    (element: HTMLDivElement | null) => {
      if (!element || isFetching || isFetchNextPageError) return
      const observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            void fetchNextPage({ cancelRefetch: false })
          }
        },
        { rootMargin: "200px" },
      )
      observer.observe(element)
      return () => observer.disconnect()
    },
    [fetchNextPage, isFetching, isFetchNextPageError],
  )

  if (data.length === 0) {
    return <EmptyItems filtered={filtered} onClearCategory={onClearCategory} />
  }

  return (
    <>
      {data.map((payment) => {
        if (payment.id === undefined) {
          return null
        }
        const paymentId = payment.id

        return (
          <PaymentItem
            key={paymentId}
            category={payment.category ?? null}
            payment={payment}
            onOpen={(trigger) => onOpenPayment(paymentId, trigger)}
          />
        )
      })}
      {hasNextPage &&
        (isFetchingNextPage ? (
          <Text as="output" color="gray" size="2">
            {t("common.loading")}
          </Text>
        ) : isFetchNextPageError ? (
          <PaymentListError
            additional
            onRetry={() => {
              onRetryFocus()
              void fetchNextPage({ cancelRefetch: false })
            }}
          />
        ) : (
          <div ref={observeEnd} aria-hidden />
        ))}
    </>
  )
})

function EmptyItems({
  filtered,
  onClearCategory,
}: {
  filtered: boolean
  onClearCategory: () => void
}) {
  const { t } = useTranslation()

  return (
    <Flex align="start" direction="column" gap="2">
      <Text color="gray">{t("payments.list.empty")}</Text>
      {filtered ? (
        <Button variant="soft" onClick={onClearCategory}>
          {t("payments.list.clearFilter")}
        </Button>
      ) : null}
    </Flex>
  )
}

function SkeltonItems() {
  return (
    <>
      <PaymentCard loading interactive />
      <PaymentCard loading interactive />
      <PaymentCard loading interactive />
    </>
  )
}

function PaymentListError({
  onRetry,
  additional = false,
}: {
  onRetry: () => void
  additional?: boolean
}) {
  const { t } = useTranslation()

  return (
    <Flex direction="column" gap="2" align="start">
      <Text color="red" role="alert">
        {t(additional ? "payments.list.loadMoreError" : "payments.list.loadError")}
      </Text>
      <Button type="button" variant="soft" onClick={onRetry}>
        {t("common.retry")}
      </Button>
    </Flex>
  )
}

import { PlusIcon } from "@radix-ui/react-icons"
import { QueryErrorResetBoundary } from "@tanstack/react-query"
import { type ReactNode, Suspense, useState } from "react"
import { ErrorBoundary } from "react-error-boundary"
import { useTranslation } from "react-i18next"

import { Button } from "../../../components/buttons/ActionButton"
import { Container, Flex } from "../../../components/layout/Layout"
import { Skeleton } from "../../../components/misc/Surface"
import { Heading, Text } from "../../../components/misc/Typography"
import { useSelectedBook } from "../../../features/books"
import { CreatePaymentModal, PaymentCard, RecentPayments } from "../../../features/payments"
import { MonthlySpendingChart, Summary } from "../../../features/summaryByMonth"
import { useSupabaseSession } from "../../../providers/supabase/useSupabaseSession"
import { useDateRange } from "../../../utils/useDateRange"
import { AppLayout } from "../../AppLayout"
import { useInitializeMonthSearch } from "../../useInitializeMonthSearch"
import { TopPage } from "../TopPage"

import styles from "./HomePage.module.css"

export function HomePage() {
  useInitializeMonthSearch()
  const { status, session } = useSupabaseSession()
  const { t } = useTranslation()
  const [cacheScope] = useState(() => `home-page-${crypto.randomUUID()}`)

  if (status === "unauthenticated") {
    return <TopPage />
  }

  return (
    <QueryErrorResetBoundary>
      {({ reset }) => (
        <ErrorBoundary
          onReset={reset}
          fallbackRender={({ resetErrorBoundary }) => (
            <AppLayout>
              <Container size="2">
                <Flex direction="column" gap="2" align="start">
                  <Text color="red" role="alert">
                    {t("common.failed")}
                  </Text>
                  <Button type="button" variant="soft" onClick={resetErrorBoundary}>
                    {t("common.retry")}
                  </Button>
                </Flex>
              </Container>
            </AppLayout>
          )}
          resetKeys={[session?.user.id]}
        >
          <Suspense fallback={<HomePageLoading />}>
            {session ? (
              <HomePageContent authUserId={session.user.id} cacheScope={cacheScope} />
            ) : (
              <HomePageLoading />
            )}
          </Suspense>
        </ErrorBoundary>
      )}
    </QueryErrorResetBoundary>
  )
}

function HomePageSections({
  summary,
  recentPayments,
  loading = false,
}: {
  summary: ReactNode
  recentPayments: ReactNode
  loading?: boolean
}) {
  const { date } = useDateRange()
  const { t } = useTranslation()

  return (
    <Container size="2">
      <Flex
        direction="column"
        gap="3"
        className={styles.content}
        aria-busy={loading || undefined}
        data-testid={loading ? "home-loading" : undefined}
      >
        {summary}
        <Flex direction="column" gap="2" data-testid="home-recent-section">
          <Heading as="h2" size="4" weight="medium">
            {t("payments.recent", { targetDate: date })}
          </Heading>
          {recentPayments}
        </Flex>
      </Flex>
    </Container>
  )
}

function HomePageContent({ authUserId, cacheScope }: { authUserId: string; cacheScope: string }) {
  const { book } = useSelectedBook(authUserId)
  const { t } = useTranslation()

  return (
    <AppLayout
      headerAction={
        <CreatePaymentModal
          bookId={book.id}
          trigger={
            <Button variant="soft">
              <PlusIcon aria-hidden />
              {t("payments.create.trigger")}
            </Button>
          }
        />
      }
    >
      <HomePageSections
        summary={
          <Summary
            cacheScope={cacheScope}
            monthSelectorTo="/"
            reserveSpace
            chart={<MonthlySpendingChart bookId={book.id} />}
          />
        }
        recentPayments={<RecentPayments bookId={book.id} cacheScope={cacheScope} />}
      />
    </AppLayout>
  )
}

function HomePageLoading() {
  const { t } = useTranslation()

  return (
    <AppLayout
      headerAction={
        <Skeleton>
          <Button variant="soft" disabled aria-hidden tabIndex={-1}>
            <PlusIcon aria-hidden />
            {t("payments.create.trigger")}
          </Button>
        </Skeleton>
      }
    >
      <HomePageSections
        loading
        summary={<Summary loading reserveSpace chart={<MonthlySpendingChart loading />} />}
        recentPayments={
          <Flex direction="column" gap="2" aria-hidden>
            {[0, 1, 2, 3, 4].map((row) => (
              <PaymentCard key={row} loading />
            ))}
          </Flex>
        }
      />
    </AppLayout>
  )
}

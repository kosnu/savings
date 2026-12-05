import { memo, Suspense } from "react"
import { ErrorBoundary } from "react-error-boundary"
import { useTranslation } from "react-i18next"

import { Flex } from "../../../components/layout/Layout"
import { Skeleton } from "../../../components/misc/Surface"
import { Text } from "../../../components/misc/Typography"
import { formatTargetMonthKey, toMonthStartDate, toTargetMonth } from "../../../domain/date"
import { useDateRange } from "../../../utils/useDateRange"
import { MonthlyBudgetUsage, usePrefetchEffectiveMonthlyBudget } from "../../budgets"
import { usePrefetchTotalExpenditures, useTotalExpenditures } from "./useTotalExpenditures"

import styles from "./MonthlyTotals.module.css"

function MonthlyTotals() {
  const { t } = useTranslation()
  const { date } = useDateRange()
  const targetDate = date ? toMonthStartDate(date) : null

  return (
    <Flex
      direction="column"
      flexGrow="1"
      gap="1"
      aria-label={t("payments.total.label")}
      width="100%"
    >
      {targetDate ? (
        <MonthlyTotalsContent
          targetDate={targetDate}
          targetMonth={formatTargetMonthKey(toTargetMonth(targetDate))}
        />
      ) : (
        <MonthlyTotalsLoading />
      )}
    </Flex>
  )
}

function MonthlyTotalsContent({
  targetDate,
  targetMonth,
}: {
  targetDate: Date
  targetMonth: string
}) {
  const { t } = useTranslation()

  usePrefetchTotalExpenditures(targetMonth)
  usePrefetchEffectiveMonthlyBudget(targetMonth)

  return (
    <>
      <Flex className={styles.requestState}>
        <ErrorBoundary
          fallback={<Text color="red">{t("common.failed")}</Text>}
          resetKeys={[targetMonth]}
        >
          <Suspense fallback={<TotalMoneyText loading />}>
            <MonthlyTotalRequestState targetMonth={targetMonth} />
          </Suspense>
        </ErrorBoundary>
      </Flex>
      <Flex justify="end" align="center" width="100%">
        <ErrorBoundary fallback={null} resetKeys={[targetMonth]}>
          <Suspense
            fallback={
              <MonthlyBudgetUsage
                targetDate={targetDate}
                totalExpenditures={null}
                totalExpendituresError={null}
                totalExpendituresLoading
              />
            }
          >
            <ResolvedMonthlyBudgetUsage targetDate={targetDate} targetMonth={targetMonth} />
          </Suspense>
        </ErrorBoundary>
      </Flex>
    </>
  )
}

function MonthlyTotalsLoading() {
  const { t } = useTranslation()

  return (
    <>
      <Flex align="baseline" justify="between" width="100%">
        <Text color="gray" mr="1" size="2">
          {t("payments.total.heading")}
        </Text>
        <TotalMoneyText loading />
      </Flex>
      <Flex justify="end" align="center" width="100%" />
    </>
  )
}

const MonthlyTotalRequestState = memo(function MonthlyTotalRequestState({
  targetMonth,
}: {
  targetMonth: string
}) {
  useTotalExpenditures(targetMonth)
  return null
})

function ResolvedMonthlyBudgetUsage({
  targetDate,
  targetMonth,
}: {
  targetDate: Date
  targetMonth: string
}) {
  const { data } = useTotalExpenditures(targetMonth)

  return (
    <MonthlyBudgetUsage
      targetDate={targetDate}
      totalExpenditures={data}
      totalExpendituresError={null}
      totalExpendituresLoading={false}
    />
  )
}

interface TotalMoneyTextProps {
  loading?: boolean
  text?: string
}

function TotalMoneyText({ loading = false, text = "\u00A0" }: TotalMoneyTextProps) {
  const { t } = useTranslation()

  return (
    <Skeleton
      loading={loading}
      data-testid={loading ? t("payments.total.skeleton") : undefined}
      style={{ minWidth: 0 }}
    >
      <Text align="right" aria-hidden={loading} className={styles.amount} size="2">
        {text}
      </Text>
    </Skeleton>
  )
}

const MemoisedMonthlyTotals = memo(MonthlyTotals)

export { MemoisedMonthlyTotals as MonthlyTotals }

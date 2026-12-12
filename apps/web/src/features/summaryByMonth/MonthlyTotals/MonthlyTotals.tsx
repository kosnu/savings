import { memo, Suspense } from "react"
import { ErrorBoundary } from "react-error-boundary"
import { useTranslation } from "react-i18next"

import { Flex } from "../../../components/layout/Layout"
import { Text } from "../../../components/misc/Typography"
import { formatTargetMonthKey, toMonthStartDate, toTargetMonth } from "../../../domain/date"
import { useDateRange } from "../../../utils/useDateRange"
import { MonthlyBudgetUsage, usePrefetchEffectiveMonthlyBudget } from "../../budgets"
import { usePrefetchTotalExpenditures, useTotalExpenditures } from "./useTotalExpenditures"

import styles from "./MonthlyTotals.module.css"

function MonthlyTotals({ loading = false }: { loading?: boolean }) {
  const { t } = useTranslation()
  const { date } = useDateRange()
  if (loading) return <MonthlyTotalsLoading />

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
          <Suspense fallback={null}>
            <MonthlyTotalRequestState targetMonth={targetMonth} />
          </Suspense>
        </ErrorBoundary>
      </Flex>
      <Flex justify="end" align="center" width="100%">
        <ErrorBoundary fallback={null} resetKeys={[targetMonth]}>
          <Suspense fallback={<MonthlyTotalsLoading />}>
            <ResolvedMonthlyBudgetUsage targetDate={targetDate} targetMonth={targetMonth} />
          </Suspense>
        </ErrorBoundary>
      </Flex>
    </>
  )
}

function MonthlyTotalsLoading() {
  return (
    <MonthlyBudgetUsage
      targetDate={null}
      totalExpenditures={null}
      totalExpendituresError={null}
      totalExpendituresLoading
    />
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

const MemoisedMonthlyTotals = memo(MonthlyTotals)

export { MemoisedMonthlyTotals as MonthlyTotals }

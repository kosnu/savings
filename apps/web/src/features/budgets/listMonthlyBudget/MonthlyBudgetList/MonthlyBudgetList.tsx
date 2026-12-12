import { Suspense } from "react"
import { ErrorBoundary } from "react-error-boundary"
import { useTranslation } from "react-i18next"

import { Flex } from "../../../../components/layout/Layout"
import { Skeleton } from "../../../../components/misc/Surface"
import { Text } from "../../../../components/misc/Typography"
import { toCurrency } from "../../../../utils/toCurrency"
import type { MonthlyBudget } from "../../types"
import { useMonthlyBudgets } from "../useMonthlyBudgets"

import styles from "./MonthlyBudgetList.module.css"

const monthlyBudgetListLimit = 10

export function MonthlyBudgetList() {
  const { t } = useTranslation()

  return (
    <Flex direction="column" gap="3">
      <Text as="p" size="4" weight="medium">
        {t("budgets.title")}
      </Text>
      <table className={styles.table} aria-label={t("budgets.title")}>
        <thead>
          <tr>
            <th scope="col">{t("date.month")}</th>
            <th scope="col" className={styles.amount}>
              {t("amount.label")}
            </th>
          </tr>
        </thead>
        <tbody>
          <ErrorBoundary fallback={<StatusRow color="red" text={t("budgets.loadError")} />}>
            <Suspense fallback={<LoadingRows />}>
              <MonthlyBudgetRows />
            </Suspense>
          </ErrorBoundary>
        </tbody>
      </table>
    </Flex>
  )
}

function MonthlyBudgetRows() {
  const { data: monthlyBudgets } = useMonthlyBudgets(monthlyBudgetListLimit)
  const { t } = useTranslation()

  if (monthlyBudgets.length === 0) {
    return <StatusRow color="gray" text={t("budgets.empty")} />
  }

  return monthlyBudgets.map((monthlyBudget) => (
    <MonthlyBudgetRow key={monthlyBudget.id} monthlyBudget={monthlyBudget} />
  ))
}

function LoadingRows() {
  return (
    <>
      <LoadingRow />
      <LoadingRow />
      <LoadingRow />
    </>
  )
}

function LoadingRow() {
  const { t } = useTranslation()

  return (
    <tr aria-label={t("budgets.loadingList")}>
      <td aria-hidden="true">
        <Skeleton loading>
          <Text>0000/00</Text>
        </Skeleton>
      </td>
      <td aria-hidden="true" className={styles.amount}>
        <Skeleton loading>
          <Text>¥000,000</Text>
        </Skeleton>
      </td>
    </tr>
  )
}

function StatusRow({ color, text }: { color: "gray" | "red"; text: string }) {
  return (
    <tr>
      <td colSpan={2}>
        <Text color={color}>{text}</Text>
      </td>
    </tr>
  )
}

function MonthlyBudgetRow({ monthlyBudget }: { monthlyBudget: MonthlyBudget }) {
  return (
    <tr>
      <th scope="row">{formatMonthlyBudgetMonth(monthlyBudget)}</th>
      <td className={styles.amount}>{toCurrency(monthlyBudget.amount)}</td>
    </tr>
  )
}

function formatMonthlyBudgetMonth(monthlyBudget: MonthlyBudget): string {
  return `${monthlyBudget.effectiveYear}/${String(monthlyBudget.effectiveMonth).padStart(2, "0")}`
}

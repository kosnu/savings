import { useId } from "react"
import { useTranslation } from "react-i18next"

import { Flex } from "../../../../components/layout/Layout"
import { Text } from "../../../../components/misc/Typography"
import { toCurrency } from "../../../../utils/toCurrency"
import type { MonthlyBudgetState } from "../../../budgets"
import { buildSpendingSeries, type SpendingMonth } from "../buildSpendingSeries"

import styles from "./MonthlySpendingGraph.module.css"

interface MonthlySpendingGraphProps {
  payments: { date: string; amount: number }[]
  budget: MonthlyBudgetState
  targetDate: Date
  today: Date
  history?: SpendingMonth[]
}

export function MonthlySpendingGraph({
  payments,
  budget,
  targetDate,
  today,
  history = [],
}: MonthlySpendingGraphProps) {
  const { t } = useTranslation()
  const descriptionId = useId()
  const series = buildSpendingSeries(payments, targetDate, today, history)
  const budgetAmount = budget.status === "amount" ? budget.monthlyBudget.amount : null
  const maximum = Math.max(series.actualTotal, series.forecastTotal ?? 0, budgetAmount ?? 0, 1)
  const plotWidth = 600
  const baseline = 180
  const plotTop = -4
  const plotHeight = 188
  const dayWidth = plotWidth / series.days
  const barWidth = dayWidth * 0.65
  const y = (amount: number) => baseline - (amount / maximum) * baseline
  const tickPosition = (amount: number) => `${((y(amount) - plotTop) / plotHeight) * 100}%`
  // 予算線に近い目盛りは、重ねずに金額付きの予算ラベルで置き換える。
  const ticks = [maximum, maximum / 2, 0].filter(
    (amount) => budgetAmount === null || Math.abs(y(amount) - y(budgetAmount)) >= 24,
  )
  const bars = [...series.actual.slice(1), ...series.forecast.slice(1)].filter(
    ({ amount }) => amount > 0,
  )
  const actualLabel = t(
    series.period === "future" ? "summary.spendingChart.recorded" : "summary.spendingChart.actual",
  )
  const comparison = series.period === "past" ? series.actualTotal : series.forecastTotal
  const difference = budgetAmount !== null && comparison !== null ? budgetAmount - comparison : null
  const explanation =
    series.period === "past"
      ? t("summary.spendingChart.past")
      : series.period === "future"
        ? t("summary.spendingChart.future")
        : series.forecastTotal === null
          ? t("summary.spendingChart.noHistory")
          : null

  return (
    <Flex direction="column" gap="2">
      <figure
        className={styles.figure}
        aria-label={t("summary.spendingChart.title")}
        aria-describedby={explanation ? descriptionId : undefined}
      >
        <div className={styles.chart}>
          <div className={styles.axis}>
            {ticks.map((amount) => (
              <Text
                key={amount}
                size="1"
                color="gray"
                className={styles.tick}
                style={{ top: tickPosition(amount) }}
                aria-hidden="true"
              >
                {toCurrency(Math.round(amount))}
              </Text>
            ))}
            {budgetAmount !== null && (
              <Text
                size="1"
                weight="medium"
                className={styles.tick}
                style={{ top: tickPosition(budgetAmount) }}
              >
                {t("summary.monthlyBudget")} {toCurrency(budgetAmount)}
              </Text>
            )}
          </div>
          <svg
            className={`${styles.plot} ${styles.plotHeight}`}
            viewBox={`-2 ${plotTop} 604 ${plotHeight}`}
            preserveAspectRatio="none"
            aria-label={t("summary.spendingChart.graphLabel")}
          >
            {[0, maximum / 2, maximum].map((amount) => (
              <line
                key={amount}
                x1="0"
                y1={y(amount)}
                x2={plotWidth}
                y2={y(amount)}
                className={styles.gridLine}
              />
            ))}
            {bars.map(({ day, amount }) => (
              <rect
                key={day}
                x={(day - 0.5) * dayWidth - barWidth / 2}
                y={y(amount)}
                width={barWidth}
                height={baseline - y(amount)}
                className={day > series.throughDay ? styles.forecast : styles.actual}
              />
            ))}
            {budgetAmount !== null && (
              <line
                x1="0"
                y1={y(budgetAmount)}
                x2={plotWidth}
                y2={y(budgetAmount)}
                className={styles.budget}
              />
            )}
          </svg>
          <span />
          <Flex justify="between" aria-hidden="true">
            <Text size="1" color="gray">
              {t("summary.spendingChart.start")}
            </Text>
            <Text size="1" color="gray">
              {t("summary.spendingChart.day", { day: Math.round(series.days / 2) })}
            </Text>
            <Text size="1" color="gray">
              {t("summary.spendingChart.day", { day: series.days })}
            </Text>
          </Flex>
        </div>
        <Flex as="figcaption" direction="column" gap="1" mt="2">
          <LegendRow label={actualLabel} amount={toCurrency(series.actualTotal)} series="actual" />
          {series.forecastTotal !== null && (
            <LegendRow
              label={t("summary.spendingChart.forecast")}
              amount={toCurrency(series.forecastTotal)}
              series="forecast"
            />
          )}
        </Flex>
      </figure>
      {difference !== null && (
        <Text as="p" size="2" color={difference < 0 ? "yellow" : "green"}>
          {t(
            series.period === "current"
              ? difference < 0
                ? "summary.spendingChart.overForecast"
                : "summary.spendingChart.remainingForecast"
              : difference < 0
                ? "summary.spendingChart.over"
                : "summary.spendingChart.within",
            { amount: toCurrency(Math.abs(difference)) },
          )}
        </Text>
      )}
      {explanation && (
        <Text as="p" size="1" color="gray" id={descriptionId}>
          {explanation}
        </Text>
      )}
    </Flex>
  )
}

function LegendRow({
  label,
  amount,
  series,
}: {
  label: string
  amount: string
  series: "actual" | "forecast"
}) {
  return (
    <Flex justify="between" gap="3" wrap="wrap">
      <Flex align="center" gap="2">
        <svg width="24" height="12" aria-hidden="true">
          <rect x="8" y="1" width="8" height="10" className={styles[series]} />
        </svg>
        <Text size="2" color="gray">
          {label}
        </Text>
      </Flex>
      <Text size="2" weight="medium" className={styles.amount}>
        {amount}
      </Text>
    </Flex>
  )
}

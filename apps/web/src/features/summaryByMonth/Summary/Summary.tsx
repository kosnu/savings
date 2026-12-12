import type { ReactNode } from "react"
import { useTranslation } from "react-i18next"

import { Flex } from "../../../components/layout/Layout"
import { Card, Skeleton } from "../../../components/misc/Surface"
import { CategoryTotals } from "../CategoryTotals"
import { MonthlyTotals } from "../MonthlyTotals"
import { MonthSelector } from "../MonthSelector"

import styles from "./Summary.module.css"

interface SummaryProps {
  cacheScope?: string
  monthSelectorTo?: "/" | "/payments"
  loading?: boolean
  reserveSpace?: boolean
  chart?: ReactNode
}

export function Summary({
  cacheScope,
  monthSelectorTo,
  loading = false,
  reserveSpace = false,
  chart,
}: SummaryProps) {
  const { t } = useTranslation()

  return (
    <Flex
      as="section"
      direction="column"
      gap="3"
      width="100%"
      aria-label={t("summary.monthlyOverview")}
    >
      <Flex justify="center">
        <Skeleton loading={loading}>
          <div inert={loading}>
            <MonthSelector to={monthSelectorTo} />
          </div>
        </Skeleton>
      </Flex>
      <Card>
        <Flex direction="column" width="100%" className={reserveSpace ? styles.monthly : undefined}>
          <MonthlyTotals loading={loading} />
        </Flex>
      </Card>
      {chart}
      <Card>
        <CategoryTotals loading={loading} cacheScope={cacheScope} />
      </Card>
    </Flex>
  )
}

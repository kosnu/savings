import type { ReactNode } from "react"
import { useTranslation } from "react-i18next"

import { Box, Flex } from "../../../components/layout/Layout"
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
    <Flex asChild direction="column" gap="3" width="100%">
      <section aria-label={t("summary.monthlyOverview")}>
        <Flex justify="center">
          <Skeleton loading={loading}>
            <Box inert={loading}>
              <MonthSelector to={monthSelectorTo} />
            </Box>
          </Skeleton>
        </Flex>
        <Card size="2">
          <Flex
            direction="column"
            width="100%"
            className={reserveSpace ? styles.monthly : undefined}
          >
            <MonthlyTotals loading={loading} />
          </Flex>
        </Card>
        {chart}
        <Card size="2">
          <Box>
            <CategoryTotals loading={loading} cacheScope={cacheScope} />
          </Box>
        </Card>
      </section>
    </Flex>
  )
}

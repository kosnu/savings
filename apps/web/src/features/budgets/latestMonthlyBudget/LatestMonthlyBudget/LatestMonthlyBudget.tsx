import { Pencil1Icon, PlusIcon, TrashIcon } from "@radix-ui/react-icons"
import { Suspense, useState } from "react"
import { ErrorBoundary } from "react-error-boundary"
import { useTranslation } from "react-i18next"

import { Button } from "../../../../components/buttons/ActionButton"
import { Flex } from "../../../../components/layout/Layout"
import { Skeleton } from "../../../../components/misc/Surface"
import { Heading, Text } from "../../../../components/misc/Typography"
import {
  formatTargetMonthKey,
  isSupportedDate,
  MAX_DATE_ONLY,
  MIN_DATE_ONLY,
  resolveTargetMonth,
} from "../../../../domain/date"
import { toCurrency } from "../../../../utils/toCurrency"
import { CreateMonthlyBudgetModal } from "../../createMonthlyBudget/CreateMonthlyBudgetModal"
import { useEffectiveMonthlyBudget } from "../../getMonthlyBudget/useEffectiveMonthlyBudget"
import { RemoveMonthlyBudgetModal } from "../../removeMonthlyBudget/RemoveMonthlyBudgetModal"
import type { MonthlyBudget } from "../../types"
import { UpdateMonthlyBudgetModal } from "../../updateMonthlyBudget/UpdateMonthlyBudgetModal"

export function LatestMonthlyBudget() {
  const { t } = useTranslation()
  const [targetMonth] = useState(() => {
    const now = new Date()
    return isSupportedDate(now)
      ? formatTargetMonthKey(resolveTargetMonth(undefined, undefined, now))
      : null
  })

  return (
    <Flex direction="column" gap="3">
      <Heading as="h3" size="4" weight="medium">
        {t("budgets.thisMonthTitle")}
      </Heading>
      {targetMonth === null ? (
        <Text color="red" role="alert">
          {t("date.outOfRange", { min: MIN_DATE_ONLY, max: MAX_DATE_ONLY })}
        </Text>
      ) : (
        <ErrorBoundary
          fallback={
            <Text color="red" role="alert">
              {t("budgets.loadError")}
            </Text>
          }
          resetKeys={[targetMonth]}
        >
          <Suspense fallback={<LatestMonthlyBudgetLoading />}>
            <LatestMonthlyBudgetContent targetMonth={targetMonth} />
          </Suspense>
        </ErrorBoundary>
      )}
    </Flex>
  )
}

function LatestMonthlyBudgetContent({ targetMonth }: { targetMonth: string }) {
  const { data: monthlyBudgetState } = useEffectiveMonthlyBudget(targetMonth)
  const { t } = useTranslation()

  if (monthlyBudgetState.status !== "amount") {
    return (
      <Flex align="center" justify="between" gap="3" wrap="wrap">
        <Text color="gray">
          {t(monthlyBudgetState.status === "none" ? "common.noBudget" : "common.notSet")}
        </Text>
        <CreateMonthlyBudgetModal
          trigger={
            <Button variant="soft">
              <PlusIcon /> {t("budgets.create")}
            </Button>
          }
        />
      </Flex>
    )
  }

  return <LatestMonthlyBudgetRow monthlyBudget={monthlyBudgetState.monthlyBudget} />
}

function LatestMonthlyBudgetLoading() {
  const { t } = useTranslation()

  return (
    <Flex aria-label={t("budgets.loadingLatest")} align="center" justify="between" gap="3">
      <Skeleton loading>
        <Text>¥000,000</Text>
      </Skeleton>
      <Flex gap="2">
        <Skeleton>
          <Button variant="soft" disabled>
            <Pencil1Icon /> {t("budgets.edit")}
          </Button>
        </Skeleton>
        <Skeleton>
          <Button variant="soft" disabled>
            <TrashIcon /> {t("budgets.remove")}
          </Button>
        </Skeleton>
      </Flex>
    </Flex>
  )
}

function LatestMonthlyBudgetRow({ monthlyBudget }: { monthlyBudget: MonthlyBudget }) {
  const { t } = useTranslation()

  return (
    <Flex align="center" justify="between" gap="3">
      <Text>{toCurrency(monthlyBudget.amount)}</Text>
      <Flex gap="2">
        <UpdateMonthlyBudgetModal
          monthlyBudget={monthlyBudget}
          trigger={
            <Button variant="soft">
              <Pencil1Icon /> {t("budgets.edit")}
            </Button>
          }
        />
        <RemoveMonthlyBudgetModal
          monthlyBudgetId={monthlyBudget.id}
          trigger={
            <Button color="red" variant="soft">
              <TrashIcon /> {t("budgets.remove")}
            </Button>
          }
        />
      </Flex>
    </Flex>
  )
}

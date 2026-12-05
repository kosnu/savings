import { ChevronRight as ChevronRightIcon } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Flex } from "../../../../components/layout/Layout"
import { Badge, Card, Skeleton } from "../../../../components/misc/Surface"
import { Text } from "../../../../components/misc/Typography"

interface PaymentCardProps {
  loading?: boolean
  date?: string
  categoryName?: string
  note?: string
  amount?: string
  interactive?: boolean
}

export function PaymentCard({
  loading = false,
  date = "0000/00/00",
  categoryName = "Category name",
  note = "Note",
  amount = "¥0,000,000",
  interactive = false,
}: PaymentCardProps) {
  const { t } = useTranslation()

  return (
    <Card aria-label={loading ? "loading-payment-item" : "payment-item"} size="2">
      <Flex direction="column" gap="1">
        <Flex direction="row" justify="between" align="center" gap="2">
          <Flex direction="row" align="center" gap="2">
            <Skeleton loading={loading}>
              <Text size="3" color="gray">
                {date}
              </Text>
              <Badge size="3">{loading ? t("categories.namePlaceholder") : categoryName}</Badge>
            </Skeleton>
          </Flex>
          {interactive ? <ChevronRightIcon width="20" height="20" aria-hidden /> : null}
        </Flex>
        <Skeleton loading={loading}>
          <Text size="5">{loading ? t("payments.note.label") : note}</Text>
        </Skeleton>
        <Skeleton loading={loading}>
          <Text align="right" size="6" weight="bold">
            {amount}
          </Text>
        </Skeleton>
      </Flex>
    </Card>
  )
}

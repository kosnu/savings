import { Button } from "@base-ui/react/button"
import { ChevronRightIcon } from "@radix-ui/react-icons"
import type { MouseEvent } from "react"
import { useTranslation } from "react-i18next"

import { Flex } from "../../../../components/layout/Layout"
import { Badge } from "../../../../components/misc/Surface"
import { Text } from "../../../../components/misc/Typography"
import { getDateFormat } from "../../../../i18n"
import type { Payment, PaymentCategory } from "../../../../types/payment"
import { formatDateToLocaleString } from "../../../../utils/formatter/formatDateToLocaleString"
import { toCurrency } from "../../../../utils/toCurrency"
import { formatCategoryLabel } from "../../../categories"

import styles from "./PaymentItem.module.css"

interface PaymentItemProps {
  category: PaymentCategory | null
  payment: Payment
  onOpen: (trigger: HTMLButtonElement) => void
}

export function PaymentItem({ category, payment, onOpen }: PaymentItemProps) {
  const { i18n, t } = useTranslation()
  const dateLabel = formatDateToLocaleString(
    payment.date,
    getDateFormat(i18n.resolvedLanguage),
    i18n.resolvedLanguage,
  )
  const noteValue = payment.note ? payment.note : t("payments.note.placeholder")
  const amountValue = toCurrency(payment.amount)

  const label = [dateLabel, category?.name, noteValue, amountValue].filter(Boolean).join(" ")

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    onOpen(event.currentTarget)
  }

  return (
    <Button className={styles.trigger} onClick={handleClick} aria-label={label}>
      <Flex as="span" direction="row" justify="between" align="center" gap="2">
        <Flex as="span" direction="row" align="center" gap="2">
          <Text size="3" color="gray">
            {dateLabel}
          </Text>
          {category ? (
            <Badge large>{formatCategoryLabel(category.name, category.emoji)}</Badge>
          ) : null}
        </Flex>
        <ChevronRightIcon className={styles.chevron} width="20" height="20" aria-hidden />
      </Flex>
      <Text data-has-note={!!payment.note} className={styles.note} color="gray" size="5">
        {noteValue}
      </Text>
      <Text align="right" size="6" weight="bold">
        {amountValue}
      </Text>
    </Button>
  )
}

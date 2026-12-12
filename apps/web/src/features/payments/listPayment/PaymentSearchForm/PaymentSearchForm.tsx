import { useNavigate } from "@tanstack/react-router"
import { useId } from "react"
import { useTranslation } from "react-i18next"

import { MonthPicker } from "../../../../components/inputs/MonthPicker"
import { Flex } from "../../../../components/layout/Layout"
import { Text } from "../../../../components/misc/Typography"
import { useDateRange } from "../../../../utils/useDateRange"
import { PaymentCategoryFilter } from "../PaymentCategoryFilter"

import styles from "./PaymentSearchForm.module.css"

export function PaymentSearchForm() {
  const { t } = useTranslation()
  const { date } = useDateRange()
  const navigate = useNavigate({ from: "/payments" })
  const categoryId = useId()

  const handleMonthChange = (nextDate: Date | undefined) => {
    if (!nextDate) return

    void navigate({
      to: "/payments",
      search: (prev) => ({
        ...prev,
        year: String(nextDate.getFullYear()),
        month: String(nextDate.getMonth() + 1),
      }),
    })
  }

  return (
    <search className={styles.search} aria-label={t("payments.search.title")}>
      <fieldset className={styles.monthField}>
        <Text as="legend" size="2" weight="bold" className={styles.monthLabel}>
          {t("payments.search.month")}
        </Text>
        <MonthPicker size="2" value={date} onChange={handleMonthChange} />
      </fieldset>

      <Flex direction="column" gap="1" minWidth="0">
        <Text as="label" size="2" weight="bold" htmlFor={categoryId}>
          {t("payments.category.label")}
        </Text>
        <PaymentCategoryFilter id={categoryId} />
      </Flex>
    </search>
  )
}

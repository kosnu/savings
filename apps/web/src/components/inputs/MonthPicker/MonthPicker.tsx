import { useCallback, type ComponentProps } from "react"
import { useTranslation } from "react-i18next"

import {
  clampDateToSupportedRange,
  isSupportedDate,
  MAX_YEAR,
  MIN_YEAR,
  resolveTargetMonth,
} from "../../../domain/date"
import { getDateLocale } from "../../../i18n"
import { Flex } from "../../layout/Layout"
import { Select } from "../Select"

interface MonthPickerProps {
  id?: string
  name?: string
  onChange?: (date: Date | undefined) => void
  size?: ComponentProps<typeof Select>["size"]
  value?: Date
}

const MONTH_VALUES = Array.from({ length: 12 }, (_, i) => i + 1)

const YEARS = Array.from({ length: MAX_YEAR - MIN_YEAR + 1 }, (_, i) => {
  const year = MIN_YEAR + i
  return { value: year.toString(), label: year.toString() }
})

export function MonthPicker(props: MonthPickerProps) {
  const { id, name, onChange, size, value } = props
  const { i18n, t } = useTranslation()

  const supportedValue = value && isSupportedDate(value) ? value : undefined
  const currentMonth = supportedValue ? (supportedValue.getMonth() + 1).toString() : null
  const currentYear = supportedValue ? supportedValue.getFullYear().toString() : null

  const handleMonthChange = useCallback(
    (month: string | null) => {
      if (month === null) return
      const targetMonth = resolveTargetMonth(
        currentYear ?? undefined,
        month,
        clampDateToSupportedRange(new Date()),
      )
      onChange?.(new Date(targetMonth.year, targetMonth.month - 1, 1))
    },
    [currentYear, onChange],
  )

  const handleYearChange = useCallback(
    (year: string | null) => {
      if (year === null) return
      const targetMonth = resolveTargetMonth(
        year,
        currentMonth ?? undefined,
        clampDateToSupportedRange(new Date()),
      )
      onChange?.(new Date(targetMonth.year, targetMonth.month - 1, 1))
    },
    [currentMonth, onChange],
  )

  return (
    <Flex gap="2" align="center">
      <Select
        items={YEARS}
        size={size}
        value={currentYear}
        onValueChange={handleYearChange}
        aria-label={t("date.year")}
        placeholder={t("date.selectYear")}
      />
      <span>/</span>
      <Select
        items={MONTH_VALUES.map((month) => ({
          value: String(month),
          label: formatMonthLabel(month, i18n.resolvedLanguage),
        }))}
        size={size}
        name={name}
        value={currentMonth}
        onValueChange={handleMonthChange}
        aria-label={t("date.month")}
        id={id}
        placeholder={t("date.selectMonth")}
      />
    </Flex>
  )
}

function formatMonthLabel(month: number, language: string | undefined): string {
  return new Intl.DateTimeFormat(getDateLocale(language), { month: "long" }).format(
    new Date(2024, month - 1, 1),
  )
}

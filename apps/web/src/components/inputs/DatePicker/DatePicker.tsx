import { Popover } from "@base-ui/react/popover"
import { DayPicker } from "@daypicker/react"
import { CalendarIcon } from "@radix-ui/react-icons"
import { enUS, ja } from "date-fns/locale"
import { type ComponentProps, useState } from "react"
import { useTranslation } from "react-i18next"

import {
  clampDateToSupportedRange,
  isSupportedDate,
  MAX_YEAR,
  MIN_YEAR,
} from "../../../domain/date"
import { getDateFormat, toAppLanguage } from "../../../i18n"
import { formatDateToLocaleString } from "../../../utils/formatter/formatDateToLocaleString"
import { PopoverPanel } from "../../overlay/PopoverPanel"
import { TextField } from "../TextField"

import "@daypicker/react/style.css"

type DatePickerProps = Pick<
  ComponentProps<typeof TextField>,
  | "aria-invalid"
  | "aria-describedby"
  | "autoFocus"
  | "disabled"
  | "id"
  | "name"
  | "onBlur"
  | "size"
  | "required"
> & {
  hideIcon?: boolean
  value?: Date
  onChange?: (date: Date | undefined) => void
  onCancel?: () => void
}

export function DatePicker({
  autoFocus,
  disabled,
  hideIcon,
  id,
  onCancel,
  onChange,
  required,
  value,
  ...inputProps
}: DatePickerProps) {
  const { i18n, t } = useTranslation()
  const [open, setOpen] = useState(() => Boolean(autoFocus && !disabled))
  const language = toAppLanguage(i18n.resolvedLanguage)
  const minimumDate = new Date(MIN_YEAR, 0, 1)
  const maximumDate = new Date(MAX_YEAR, 11, 31)

  return (
    <Popover.Root
      open={open}
      onOpenChange={(nextOpen, details) => {
        setOpen(nextOpen)
        if (details.reason === "escape-key") onCancel?.()
      }}
    >
      <Popover.Trigger
        id={id}
        nativeButton={false}
        disabled={disabled}
        role={undefined}
        aria-expanded={undefined}
        onKeyDown={(event) => {
          if (!open && onCancel && event.key === "Escape") {
            event.stopPropagation()
            onCancel()
          }
        }}
        render={
          <TextField
            {...inputProps}
            autoFocus={autoFocus}
            disabled={disabled}
            placeholder={t("date.pick")}
            readOnly
            value={value ? formatDateToLocaleString(value, getDateFormat(language), language) : ""}
            leadingIcon={hideIcon ? undefined : <CalendarIcon width="18" height="18" />}
          />
        }
      />
      <PopoverPanel aria-label={t("date.pick")}>
        <DayPicker
          locale={language === "ja" ? ja : enUS}
          mode="single"
          required={required}
          selected={value}
          defaultMonth={value ? clampDateToSupportedRange(value) : undefined}
          startMonth={minimumDate}
          endMonth={maximumDate}
          disabled={{ before: minimumDate, after: maximumDate }}
          onSelect={(date: Date | undefined) => {
            if (date && !isSupportedDate(date)) return
            onChange?.(date)
            setOpen(false)
          }}
        />
      </PopoverPanel>
    </Popover.Root>
  )
}

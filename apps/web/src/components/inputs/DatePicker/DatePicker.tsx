import { DayPicker } from "@daypicker/react"
import { CalendarIcon } from "@radix-ui/react-icons"
import { isSameDay } from "date-fns"
import { enUS, ja } from "date-fns/locale"
import { type ComponentProps, type KeyboardEvent, useCallback, useRef, useState } from "react"
import { useTranslation } from "react-i18next"

import {
  clampDateToSupportedRange,
  isSupportedDate,
  MAX_YEAR,
  MIN_YEAR,
} from "../../../domain/date"
import { getDateFormat, toAppLanguage } from "../../../i18n"
import { formatDateToLocaleString } from "../../../utils/formatter/formatDateToLocaleString"
import { Popover } from "../../overlay/Popover"
import { TextField } from "../TextField"

import "@daypicker/react/style.css"

interface ModeSingleProps {
  onChange?: (date: Date | undefined) => void
  value?: Date
}

type DatePickerProps = {
  autoFocus?: boolean
  disabled?: boolean
  id?: string
  name?: string
  onEscapeKeyDown?: () => void
  required?: boolean
  size?: ComponentProps<typeof TextField>["size"]
} & ModeSingleProps &
  Pick<ComponentProps<typeof TextField>, "aria-invalid" | "aria-describedby" | "onBlur">

export function DatePicker(props: DatePickerProps) {
  const { i18n, t } = useTranslation()
  const {
    "aria-invalid": ariaInvalid,
    "aria-describedby": ariaDescribedBy,
    autoFocus,
    disabled,
    id,
    name,
    onChange,
    onBlur,
    onEscapeKeyDown,
    required,
    size,
    value,
    ...restProps
  } = props
  const [open, setOpen] = useState(() => Boolean(autoFocus && !disabled))
  const inputRef = useRef<HTMLInputElement>(null)
  const sameDayClickRef = useRef(false)
  const language = toAppLanguage(i18n.resolvedLanguage)
  const minimumDate = new Date(MIN_YEAR, 0, 1)
  const maximumDate = new Date(MAX_YEAR, 11, 31)

  const handleOpenChange = useCallback(
    (nextOpen: boolean) => {
      setOpen(nextOpen && !disabled)
    },
    [disabled],
  )

  const handleChange = useCallback(
    (date: Date | undefined) => {
      if (date && !isSupportedDate(date)) return

      if (sameDayClickRef.current && date && value && isSameDay(date, value)) {
        sameDayClickRef.current = false
        return
      }

      sameDayClickRef.current = false
      onChange?.(date)
      setOpen(false)
      inputRef.current?.focus()
    },
    [onChange, value],
  )

  const handleDayClick = useCallback(
    (day: Date) => {
      if (!isSupportedDate(day)) return

      if (!required || !value || !isSameDay(day, value)) {
        return
      }

      sameDayClickRef.current = true
      onChange?.(day)
      setOpen(false)
      inputRef.current?.focus()
    },
    [onChange, required, value],
  )

  const handleEscapeKeyDown = useCallback(() => {
    setOpen(false)
    inputRef.current?.focus()
    onEscapeKeyDown?.()
  }, [onEscapeKeyDown])

  const handleInputChange = useCallback(() => {
    // 入力欄は日付表示専用で、値変更はカレンダー選択でのみ受け付ける。
    // `readOnly` は既存の見た目に影響するため使わず、controlled input 警告の抑止だけを行う。
  }, [])

  const handleInputKeyDown = useCallback(
    (event: KeyboardEvent<HTMLInputElement>) => {
      if (event.key !== "Escape") return

      event.preventDefault()
      event.stopPropagation()
      setOpen(false)
      onEscapeKeyDown?.()
    },
    [onEscapeKeyDown],
  )

  return (
    <div>
      <Popover.Root
        open={open}
        onOpenChange={(nextOpen, details) => {
          if (!nextOpen && details.reason === "escape-key") {
            handleEscapeKeyDown()
            return
          }
          handleOpenChange(nextOpen)
        }}
      >
        <Popover.Trigger
          nativeButton={false}
          disabled={disabled}
          render={({ tabIndex: _tabIndex, role: _role, ...triggerProps }) => (
            <div
              {...triggerProps}
              aria-controls={undefined}
              aria-expanded={undefined}
              aria-haspopup={undefined}
            >
              <TextField
                ref={inputRef}
                aria-haspopup="dialog"
                aria-controls={triggerProps["aria-controls"]}
                aria-invalid={ariaInvalid}
                aria-describedby={ariaDescribedBy}
                autoFocus={autoFocus}
                disabled={disabled}
                id={id}
                name={name}
                placeholder={t("date.pick")}
                size={size}
                value={
                  value ? formatDateToLocaleString(value, getDateFormat(language), language) : ""
                }
                onChange={handleInputChange}
                onBlur={onBlur}
                onKeyDown={handleInputKeyDown}
                leadingIcon={<CalendarIcon width="18" height="18" />}
              />
            </div>
          )}
        />
        <Popover.Content initialFocus={false}>
          <DayPicker
            {...restProps}
            locale={language === "ja" ? ja : enUS}
            mode="single"
            required={required}
            selected={value}
            defaultMonth={value ? clampDateToSupportedRange(value) : undefined}
            startMonth={minimumDate}
            endMonth={maximumDate}
            disabled={{ before: minimumDate, after: maximumDate }}
            onDayClick={handleDayClick}
            onSelect={handleChange}
          />
        </Popover.Content>
      </Popover.Root>
    </div>
  )
}

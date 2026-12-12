import type { ComponentProps, ReactNode } from "react"
import { useTranslation } from "react-i18next"

import { Select, SelectOption } from "../../../../components/inputs/Select"
import type { Category } from "../../../../types/category"

type CategorySelectProps = Pick<
  ComponentProps<typeof Select>,
  | "autoFocus"
  | "disabled"
  | "id"
  | "size"
  | "open"
  | "alignItemWithTrigger"
  | "onOpenChange"
  | "ref"
> & {
  value?: string
  children?: ReactNode
  items?: Category[]
  onChange?: (category: string) => void
}

const NONE_CATEGORY_VALUE = "none"

export function CategorySelect({
  value,
  children,
  items = [],
  onChange,
  ...props
}: CategorySelectProps) {
  const { t } = useTranslation()
  const selectValue = value === "" ? NONE_CATEGORY_VALUE : (value ?? NONE_CATEGORY_VALUE)
  const selected = items.find((category) => String(category.id) === selectValue)

  return (
    <Select
      {...props}
      items={[{ value: NONE_CATEGORY_VALUE, label: t("payments.category.none"), muted: true }]}
      valueLabel={selected?.name}
      fullWidth
      name="category"
      value={selectValue}
      onValueChange={(next) => {
        if (next !== null) onChange?.(next === NONE_CATEGORY_VALUE ? "" : next)
      }}
    >
      {children}
    </Select>
  )
}

export function CategoryOption({ category }: { category: Category }) {
  return <SelectOption value={String(category.id)}>{category.name}</SelectOption>
}

export function ErrorCategoryOption() {
  const { t } = useTranslation()

  return (
    <SelectOption disabled value="error">
      {t("payments.category.error")}
    </SelectOption>
  )
}

export function LoadingCategoryOption() {
  const { t } = useTranslation()

  return (
    <SelectOption disabled value="loading">
      {t("payments.category.loading")}
    </SelectOption>
  )
}

import { useLocation, useNavigate } from "@tanstack/react-router"
import { memo, Suspense, useCallback } from "react"
import { ErrorBoundary } from "react-error-boundary"
import { useTranslation } from "react-i18next"

import { Select, SelectOption } from "../../../../components/inputs/Select"
import {
  CategoryOption,
  ErrorCategoryOption,
  formatCategoryLabel,
  useCategories,
  usePrefetchCategories,
} from "../../../categories"
import { toPaymentCategoryId, toPaymentCategorySearch } from "../paymentCategorySearch"
import { PAYMENT_SEARCH_CATEGORY_NONE_VALUE } from "../paymentsSearchSchema"

const PAYMENT_SEARCH_CATEGORY_ALL_VALUE = "all"

export const PaymentCategoryFilter = memo(function PaymentCategoryFilter({ id }: { id?: string }) {
  const { t } = useTranslation()
  const categorySearch = useLocation({
    select: (location) => location.search.category,
  })
  const navigate = useNavigate({ from: "/payments" })
  const categories = usePrefetchCategories()
  const categoryId = toPaymentCategoryId(categorySearch)
  const value = toPaymentCategoryFilterValue(categorySearch)
  const selectedCategoryValue = typeof categoryId === "number" ? String(categoryId) : undefined

  const handleChange = useCallback(
    (nextValue: string | null) => {
      if (nextValue === null) return
      const nextCategorySearch =
        nextValue === PAYMENT_SEARCH_CATEGORY_ALL_VALUE
          ? undefined
          : toPaymentCategorySearch(nextValue)

      void navigate({
        to: "/payments",
        search: (prev) => ({ ...prev, category: nextCategorySearch }),
      })
    },
    [navigate],
  )

  const selected = categories?.find((category) => category.id === categoryId)
  const selectedLabel = selected
    ? formatCategoryLabel(selected.name, selected.emoji)
    : selectedCategoryValue
      ? t(categories ? "payments.category.unknown" : "payments.category.loading")
      : undefined

  return (
    <Select
      id={id}
      aria-label={t("payments.category.filter")}
      fullWidth
      items={[
        { value: PAYMENT_SEARCH_CATEGORY_ALL_VALUE, label: t("payments.category.all") },
        {
          value: PAYMENT_SEARCH_CATEGORY_NONE_VALUE,
          label: t("payments.category.uncategorized"),
          muted: true,
        },
      ]}
      name="category-filter"
      value={value}
      valueLabel={selectedLabel}
      onValueChange={handleChange}
    >
      <ErrorBoundary fallback={<ErrorCategoryOption />}>
        <Suspense
          fallback={<LoadingSelectedCategoryOption selectedValue={selectedCategoryValue} />}
        >
          <PaymentCategoryOptions selectedValue={selectedCategoryValue} />
        </Suspense>
      </ErrorBoundary>
    </Select>
  )
})

interface PaymentCategoryOptionsProps {
  selectedValue?: string
}

const PaymentCategoryOptions = memo(function PaymentCategoryOptions({
  selectedValue,
}: PaymentCategoryOptionsProps) {
  const { data: categories } = useCategories()
  const hasSelectedCategory =
    selectedValue === undefined ||
    categories.some((category) => String(category.id) === selectedValue)

  return (
    <>
      {!hasSelectedCategory && <UnknownCategoryOption value={selectedValue} />}
      {categories.map((category) => (
        <CategoryOption key={category.id} category={category} />
      ))}
    </>
  )
})

function LoadingSelectedCategoryOption({ selectedValue }: { selectedValue?: string }) {
  const { t } = useTranslation()

  return (
    <SelectOption disabled value={selectedValue ?? "loading"}>
      {t("payments.category.loading")}
    </SelectOption>
  )
}

function UnknownCategoryOption({ value }: { value: string }) {
  const { t } = useTranslation()

  return (
    <SelectOption disabled value={value}>
      {t("payments.category.unknown")}
    </SelectOption>
  )
}

function toPaymentCategoryFilterValue(categorySearch?: string): string {
  const categoryId = toPaymentCategoryId(categorySearch)

  if (categoryId === undefined) {
    return PAYMENT_SEARCH_CATEGORY_ALL_VALUE
  }
  if (categoryId === null) {
    return PAYMENT_SEARCH_CATEGORY_NONE_VALUE
  }

  return String(categoryId)
}

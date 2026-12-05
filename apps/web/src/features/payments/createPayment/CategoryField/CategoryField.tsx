import { memo, Suspense, useId } from "react"
import { ErrorBoundary } from "react-error-boundary"
import { useTranslation } from "react-i18next"

import { BaseField, FieldLabel, FieldMessages } from "../../../../components/inputs/BaseField"
import {
  CategoryOption,
  CategorySelect,
  ErrorCategoryOption,
  LoadingCategoryOption,
  useCategories,
  usePrefetchCategories,
} from "../../../categories"

interface CategoryFieldProps {
  error?: boolean
  messages?: string[]
  value?: string
  onChange?: (category: string) => void
  onOpenChange?: (open: boolean) => void
}

export const CategoryField = memo(function CategoryField({
  error,
  messages,
  value,
  onChange,
  onOpenChange,
}: CategoryFieldProps) {
  const id = useId()
  const { t } = useTranslation()
  const categories = usePrefetchCategories()

  return (
    <BaseField width="300px" maxWidth="100%">
      <FieldLabel htmlFor={id}>{t("payments.category.label")}</FieldLabel>
      <CategorySelect
        items={categories}
        size={{ initial: "3", sm: "2" }}
        width="100%"
        position="popper"
        id={id}
        value={value}
        onChange={onChange}
        onOpenChange={onOpenChange}
      >
        <ErrorBoundary fallback={<ErrorCategoryOption />}>
          <Suspense fallback={<LoadingCategoryOption />}>
            <CategoryOptions />
          </Suspense>
        </ErrorBoundary>
      </CategorySelect>
      <FieldMessages error={Boolean(error)} messages={messages} />
    </BaseField>
  )
})

const CategoryOptions = memo(function CategoryOptions() {
  const { data: categories } = useCategories()

  return (
    <>
      {categories.map((category) => (
        <CategoryOption key={category.id} category={category} />
      ))}
    </>
  )
})

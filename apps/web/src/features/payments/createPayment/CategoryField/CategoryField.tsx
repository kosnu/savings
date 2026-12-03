import { memo, Suspense, useId, useState } from "react"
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
}

export const CategoryField = memo(function CategoryField({
  error,
  messages,
  value,
  onChange,
}: CategoryFieldProps) {
  const id = useId()
  const [avoidCollisions, setAvoidCollisions] = useState(true)
  const { t } = useTranslation()
  usePrefetchCategories()

  const handleOpenChange = (open: boolean) => {
    if (!open) return

    const viewport = window.visualViewport
    const trigger = document.getElementById(id)?.getBoundingClientRect()
    // キーボード収納中の上下反転を防ぐ。下に表示できる余地がある開閉回だけ固定する。
    const hasRoomBelow =
      viewport && trigger && viewport.offsetTop + viewport.height - trigger.bottom >= trigger.height
    const isViewportReduced = viewport?.scale === 1 && viewport.height < window.innerHeight
    setAvoidCollisions(!(isViewportReduced && hasRoomBelow))
  }

  return (
    <BaseField width="300px" maxWidth="100%">
      <FieldLabel htmlFor={id}>{t("payments.category.label")}</FieldLabel>
      <CategorySelect
        size={{ initial: "3", sm: "2" }}
        width="100%"
        keepOpenOnSameWidthResize
        avoidCollisions={avoidCollisions}
        id={id}
        value={value}
        onChange={onChange}
        onOpenChange={handleOpenChange}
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

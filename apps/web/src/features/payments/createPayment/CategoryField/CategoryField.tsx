import { memo, Suspense, useEffect, useId, useState } from "react"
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

const VIEWPORT_SETTLE_MS = 100
const VIEWPORT_RESIZE_FALLBACK_MS = 500

function isViewportReduced(viewport: VisualViewport | null) {
  return viewport?.scale === 1 && viewport.height < window.innerHeight
}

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
  const [selectState, setSelectState] = useState<"closed" | "waiting" | "open">("closed")
  const { t } = useTranslation()
  usePrefetchCategories()

  useEffect(() => {
    if (selectState !== "waiting") return

    const viewport = window.visualViewport
    const trigger = document.getElementById(id)
    let timer: number
    const cancel = () => {
      window.clearTimeout(timer)
      setSelectState("closed")
    }
    const scheduleOpen = () => {
      window.clearTimeout(timer)
      // キーボード収納後の window.resize が終わってから一覧を開く。
      // リサイズが来ない環境でも、待機が続かないようにする。
      const delay = isViewportReduced(viewport) ? VIEWPORT_RESIZE_FALLBACK_MS : VIEWPORT_SETTLE_MS
      timer = window.setTimeout(() => {
        setSelectState(document.activeElement === trigger ? "open" : "closed")
      }, delay)
    }

    viewport?.addEventListener("resize", scheduleOpen)
    window.addEventListener("resize", scheduleOpen)
    window.addEventListener("blur", cancel)
    trigger?.addEventListener("blur", cancel)
    scheduleOpen()

    return () => {
      window.clearTimeout(timer)
      viewport?.removeEventListener("resize", scheduleOpen)
      window.removeEventListener("resize", scheduleOpen)
      window.removeEventListener("blur", cancel)
      trigger?.removeEventListener("blur", cancel)
    }
  }, [id, selectState])

  const handleOpenChange = (open: boolean) => {
    if (!open) {
      setSelectState("closed")
      return
    }

    if (selectState === "waiting") return

    if (isViewportReduced(window.visualViewport)) {
      document.getElementById(id)?.focus()
      setSelectState("waiting")
      return
    }

    setSelectState("open")
  }

  return (
    <BaseField width="300px" maxWidth="100%">
      <FieldLabel htmlFor={id}>{t("payments.category.label")}</FieldLabel>
      <CategorySelect
        size={{ initial: "3", sm: "2" }}
        width="100%"
        open={selectState === "open"}
        position="popper"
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

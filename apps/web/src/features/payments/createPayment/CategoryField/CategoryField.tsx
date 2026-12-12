import type { SelectRootOpenChangeEventDetails } from "@base-ui/react/select"
import { memo, Suspense, useCallback, useId, useRef, useState } from "react"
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

const KEYBOARD_RESIZE_FALLBACK_MS = 600

function isViewportReduced(viewport: VisualViewport) {
  return viewport.scale === 1 && viewport.height + 1 < window.innerHeight
}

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
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const cancelPending = useRef<(() => void) | null>(null)

  const attachTrigger = useCallback((trigger: HTMLButtonElement | null) => {
    triggerRef.current = trigger
    return () => {
      cancelPending.current?.()
      triggerRef.current = null
    }
  }, [])

  const handleOpenChange = (next: boolean, details: SelectRootOpenChangeEventDetails) => {
    if (cancelPending.current) {
      details.cancel()
      cancelPending.current()
      return
    }

    const viewport = window.visualViewport
    const trigger = triggerRef.current
    if (!next || !viewport || !trigger || !isViewportReduced(viewport)) {
      setOpen(next)
      onOpenChange?.(next)
      return
    }

    // キーボードが閉じる前の表示領域で、一覧の位置を決めない。
    details.cancel()
    trigger.focus({ preventScroll: true })
    const listeners = new AbortController()
    const options = { signal: listeners.signal }
    let frame = 0
    const fallback = window.setTimeout(finish, KEYBOARD_RESIZE_FALLBACK_MS)

    function cleanup() {
      listeners.abort()
      window.cancelAnimationFrame(frame)
      window.clearTimeout(fallback)
      cancelPending.current = null
    }

    function cancel() {
      cleanup()
      onOpenChange?.(false)
    }

    function finish() {
      if (document.activeElement !== trigger || !trigger?.isConnected) {
        cancel()
        return
      }
      cleanup()
      setOpen(true)
      onOpenChange?.(true)
    }

    function afterResize() {
      window.cancelAnimationFrame(frame)
      if (!viewport || isViewportReduced(viewport)) return
      frame = window.requestAnimationFrame(() => {
        frame = window.requestAnimationFrame(() => {
          if (!isViewportReduced(viewport)) finish()
        })
      })
    }

    cancelPending.current = cancel
    onOpenChange?.(true)
    viewport.addEventListener("resize", afterResize, options)
    window.addEventListener("resize", afterResize, options)
    window.addEventListener("blur", cancel, options)
    trigger.addEventListener("blur", cancel, options)
    trigger.addEventListener(
      "keydown",
      (event) => {
        if (event.key !== "Escape") return
        event.preventDefault()
        event.stopPropagation()
        cancel()
      },
      options,
    )
    afterResize()
  }

  return (
    <BaseField width="300px" maxWidth="100%">
      <FieldLabel htmlFor={id}>{t("payments.category.label")}</FieldLabel>
      <CategorySelect
        items={categories}
        size="largeOnMobile"
        fullWidth
        alignItemWithTrigger={false}
        id={id}
        value={value}
        onChange={onChange}
        open={open}
        onOpenChange={handleOpenChange}
        ref={attachTrigger}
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

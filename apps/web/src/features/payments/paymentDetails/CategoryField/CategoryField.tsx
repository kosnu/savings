import type { SelectRootOpenChangeEventDetails } from "@base-ui/react/select"
import {
  type KeyboardEvent,
  type ReactNode,
  Suspense,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react"
import { ErrorBoundary } from "react-error-boundary"
import { useTranslation } from "react-i18next"

import { Flex } from "../../../../components/layout/Layout"
import { Text } from "../../../../components/misc/Typography"
import { useSnackbar } from "../../../../providers/snackbar/SnackbarProvider"
import type { PaymentId } from "../../../../types/payment"
import {
  CategoryOption,
  CategorySelect,
  ErrorCategoryOption,
  LoadingCategoryOption,
  useCategories,
  usePrefetchCategories,
} from "../../../categories"
import { useUpdatePayment } from "../../updatePayment/useUpdatePayment"
import { EditableField } from "../EditableField"

import styles from "./CategoryField.module.css"

interface CategoryFieldProps {
  bookId: number
  paymentId: PaymentId
  categoryId: number | null
  categoryName: string
  disabled?: boolean
  onEditStart: () => void
  onEditEnd: () => void
}

export function CategoryField({
  bookId,
  paymentId,
  categoryId,
  categoryName,
  disabled = false,
  onEditStart,
  onEditEnd,
}: CategoryFieldProps) {
  const id = useId()
  const { t } = useTranslation()
  const { openSnackbar } = useSnackbar()
  const { updatePayment, isPending } = useUpdatePayment(bookId)
  const categories = usePrefetchCategories()
  const currentCategoryValue = toCategoryValue(categoryId)
  const [editing, setEditing] = useState(false)
  const editingRef = useRef(false)
  const [draftCategoryId, setDraftCategoryId] = useState(currentCategoryValue)
  const [messages, setMessages] = useState<string[] | undefined>()
  const hasNoCategory = categoryId === null

  useEffect(() => {
    return () => {
      if (editingRef.current) {
        onEditEnd()
      }
    }
  }, [onEditEnd])

  const closeEditor = useCallback(() => {
    if (!editingRef.current) return

    editingRef.current = false
    setEditing(false)
    onEditEnd()
  }, [onEditEnd])

  const handleEdit = useCallback(() => {
    setDraftCategoryId(currentCategoryValue)
    setMessages(undefined)
    editingRef.current = true
    setEditing(true)
    onEditStart()
  }, [currentCategoryValue, onEditStart])

  const handleCancel = useCallback(() => {
    if (isPending) return

    setDraftCategoryId(currentCategoryValue)
    setMessages(undefined)
    closeEditor()
  }, [closeEditor, currentCategoryValue, isPending])

  const handleChange = useCallback(
    async (nextCategoryId: string) => {
      if (isPending) return

      setDraftCategoryId(nextCategoryId)

      if (nextCategoryId === currentCategoryValue) {
        setMessages(undefined)
        closeEditor()
        return
      }

      try {
        setMessages(undefined)
        await updatePayment({
          paymentId,
          patch: { categoryId: nextCategoryId },
        })
        closeEditor()
      } catch {
        const message = t("payments.details.updateCategoryFailed")

        setMessages([message])
        openSnackbar("error", message)
      }
    },
    [closeEditor, currentCategoryValue, isPending, openSnackbar, paymentId, t, updatePayment],
  )

  const handleSelectOpenChange = useCallback(
    (open: boolean, details: SelectRootOpenChangeEventDetails) => {
      if (open || details.reason === "item-press") return
      if (isPending) return
      if (draftCategoryId !== currentCategoryValue) return

      setMessages(undefined)
      closeEditor()
    },
    [closeEditor, currentCategoryValue, draftCategoryId, isPending],
  )

  return (
    <EditableField
      label={t("payments.category.label")}
      htmlFor={id}
      editing={editing}
      disabled={disabled && !editing}
      editButtonLabel={t("payments.details.editCategory")}
      onEdit={handleEdit}
      error={Boolean(messages?.length)}
      messages={messages}
      view={
        <Flex align="center" gap="2" style={{ flex: 1 }}>
          <Text className={hasNoCategory ? styles.systemLabel : undefined} size="4">
            {categoryName}
          </Text>
        </Flex>
      }
      editor={
        <InlineEditor onCancel={handleCancel} saving={isPending}>
          <CategorySelect
            items={categories}
            autoFocus
            disabled={isPending}
            id={id}
            size="3"
            fullWidth
            value={draftCategoryId}
            onChange={handleChange}
            onOpenChange={handleSelectOpenChange}
          >
            <ErrorBoundary fallback={<ErrorCategoryOption />}>
              <Suspense fallback={<LoadingCategoryOption />}>
                <CategoryOptions />
              </Suspense>
            </ErrorBoundary>
          </CategorySelect>
        </InlineEditor>
      }
    />
  )
}

function CategoryOptions() {
  const { data: categories } = useCategories()

  return (
    <>
      {categories.map((category) => (
        <CategoryOption key={category.id} category={category} />
      ))}
    </>
  )
}

interface InlineEditorProps {
  children: ReactNode
  onCancel?: () => void
  saving?: boolean
}

function InlineEditor({ children, onCancel, saving = false }: InlineEditorProps) {
  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "Escape") return

    event.preventDefault()
    event.stopPropagation()
    if (!saving) {
      onCancel?.()
    }
  }

  return (
    <div onKeyDownCapture={handleKeyDown} style={{ width: "100%" }}>
      {children}
    </div>
  )
}

function toCategoryValue(categoryId: number | null): string {
  return categoryId === null ? "" : String(categoryId)
}

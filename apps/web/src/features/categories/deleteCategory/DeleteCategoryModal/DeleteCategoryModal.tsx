import { Dialog } from "@base-ui/react/dialog"
import { TrashIcon } from "@radix-ui/react-icons"
import { useCallback, type ReactElement } from "react"
import { useTranslation } from "react-i18next"

import { Button } from "../../../../components/buttons/ActionButton"
import { CancelButton } from "../../../../components/buttons/CancelButton"
import { SubmitButton } from "../../../../components/buttons/SubmitButton"
import { Flex } from "../../../../components/layout/Layout"
import { Text } from "../../../../components/misc/Typography"
import { DialogPanel } from "../../../../components/overlay/DialogPanel"
import { useSnackbar } from "../../../../providers/snackbar/SnackbarProvider"
import { useDialog } from "../../../../utils/useDialog"
import { formatCategoryLabel } from "../../formatCategoryLabel"
import { useDeleteCategory } from "../useDeleteCategory"

interface DeleteCategoryModalProps {
  category?: {
    id: number
    name: string
    emoji?: string | null
  } | null
  trigger?: ReactElement
}

export function DeleteCategoryModal({ category, trigger }: DeleteCategoryModalProps) {
  const { open, closeDialog, onOpenChange } = useDialog()
  const { openSnackbar } = useSnackbar()
  const { deleteCategory, isPending } = useDeleteCategory()
  const { t } = useTranslation()
  const categoryName = category
    ? formatCategoryLabel(category.name, category.emoji)
    : t("categories.notFound")
  const triggerAriaLabel = category
    ? t("categories.deleteAria", { name: category.name })
    : t("categories.deleteAriaFallback")
  const resolvedTrigger = trigger ?? (
    <Button aria-label={triggerAriaLabel} color="red" size="1" variant="ghost">
      <TrashIcon aria-hidden />
      {t("categories.delete")}
    </Button>
  )

  const handleSubmit = useCallback(async () => {
    if (!category) return

    try {
      await deleteCategory(category.id)
      openSnackbar("success", t("categories.deleteSuccess"))
      closeDialog()
    } catch {
      openSnackbar("error", t("categories.deleteFailed"))
    }
  }, [category, closeDialog, deleteCategory, openSnackbar, t])

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Trigger render={resolvedTrigger} />
      <DialogPanel
        title={t("categories.deleteTitle")}
        description={t("categories.deleteDescription")}
      >
        <Text as="p" weight="medium">
          {categoryName}
        </Text>
        <Flex gap="3" mt="4" justify="end">
          <Dialog.Close render={<CancelButton disabled={isPending} />} />
          <SubmitButton
            type="button"
            color="red"
            loading={isPending}
            disabled={!category}
            onClick={handleSubmit}
          >
            {t("common.delete")}
          </SubmitButton>
        </Flex>
      </DialogPanel>
    </Dialog.Root>
  )
}

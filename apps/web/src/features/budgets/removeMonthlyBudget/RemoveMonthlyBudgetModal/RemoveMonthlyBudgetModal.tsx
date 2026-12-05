import { TriangleAlert as ExclamationTriangleIcon } from "lucide-react"
import { useCallback, useState, type ReactElement } from "react"
import { useTranslation } from "react-i18next"

import { Button } from "../../../../components/buttons/ActionButton"
import { CancelButton } from "../../../../components/buttons/CancelButton"
import { Flex } from "../../../../components/layout/Layout"
import { Callout } from "../../../../components/misc/Surface"
import { ResponsiveOverlay } from "../../../../components/overlay/ResponsiveOverlay"
import { translateMessage } from "../../../../i18n/translateMessage"
import { useDialog } from "../../../../utils/useDialog"
import { useRemoveMonthlyBudget } from "../useRemoveMonthlyBudget"

const REMOVE_MONTHLY_BUDGET_ERROR_MESSAGE = "budgets.removeFailed"

interface RemoveMonthlyBudgetModalProps {
  monthlyBudgetId: number
  trigger?: ReactElement
}

export function RemoveMonthlyBudgetModal({
  monthlyBudgetId,
  trigger,
}: RemoveMonthlyBudgetModalProps) {
  const { open, closeDialog, onOpenChange } = useDialog()
  const { t } = useTranslation()
  const { removeMonthlyBudget, isPending } = useRemoveMonthlyBudget()
  const [submitErrorMessage, setSubmitErrorMessage] = useState<string | undefined>()

  const handleRemove = useCallback(async () => {
    if (isPending) return

    try {
      setSubmitErrorMessage(undefined)
      await removeMonthlyBudget(monthlyBudgetId)
      closeDialog()
    } catch {
      setSubmitErrorMessage(REMOVE_MONTHLY_BUDGET_ERROR_MESSAGE)
    }
  }, [closeDialog, isPending, monthlyBudgetId, removeMonthlyBudget])

  const handleCancel = useCallback(() => {
    if (isPending) return

    closeDialog()
  }, [closeDialog, isPending])

  return (
    <ResponsiveOverlay
      open={open}
      onOpenChange={onOpenChange}
      dismissible={false}
      trigger={trigger ?? <Button color="red">{t("budgets.remove")}</Button>}
      title={t("budgets.removeTitle")}
      description={t("budgets.removeDescription")}
    >
      <Flex direction="column" gap="4">
        {submitErrorMessage ? (
          <Callout.Root aria-live="polite" role="alert" color="red" variant="surface" size="1">
            <Callout.Icon>
              <ExclamationTriangleIcon size={15} />
            </Callout.Icon>
            <Callout.Text>{translateMessage(t, submitErrorMessage)}</Callout.Text>
          </Callout.Root>
        ) : null}
        <Flex gap="3" justify="end">
          <CancelButton disabled={isPending} onClick={handleCancel} />
          <Button color="red" loading={isPending} onClick={() => void handleRemove()}>
            {t("common.remove")}
          </Button>
        </Flex>
      </Flex>
    </ResponsiveOverlay>
  )
}

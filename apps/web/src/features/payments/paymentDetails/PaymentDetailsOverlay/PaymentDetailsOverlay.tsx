import { useCallback, useState } from "react"
import { useTranslation } from "react-i18next"

import { Button } from "../../../../components/buttons/ActionButton"
import { Flex } from "../../../../components/layout/Layout"
import { Separator, Skeleton } from "../../../../components/misc/Surface"
import { Text } from "../../../../components/misc/Typography"
import { ResponsiveOverlay } from "../../../../components/overlay/ResponsiveOverlay"
import type { Payment, PaymentDetails, PaymentId } from "../../../../types/payment"
import { DeletePaymentModal } from "../../deletePayment/DeletePaymentModal"
import { AmountField } from "../AmountField"
import { CategoryField } from "../CategoryField"
import { NoteField } from "../NoteField"
import { PaymentDateField } from "../PaymentDateField"
import { usePaymentDetails } from "../usePaymentDetails"

interface PaymentDetailsOverlayProps {
  bookId: number
  paymentId: PaymentId | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function PaymentDetailsOverlay({
  bookId,
  paymentId,
  open,
  onOpenChange,
}: PaymentDetailsOverlayProps) {
  const { t } = useTranslation()
  const { data: payment, isLoading, error } = usePaymentDetails(bookId, paymentId)
  const [isEditingField, setIsEditingField] = useState(false)
  const [paymentPendingDelete, setPaymentPendingDelete] = useState<Payment | null>(null)
  const hasPaymentId = paymentId !== null
  const hasPaymentDetails = payment !== null && payment !== undefined
  const canShowPaymentDetails = hasPaymentId && hasPaymentDetails
  const isNotFound = open && !isLoading && !error && !canShowPaymentDetails
  const description = error
    ? t("payments.details.loadError")
    : isNotFound
      ? t("payments.details.notFound")
      : t("payments.details.description")
  const handleOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen) {
        setIsEditingField(false)
      }
      onOpenChange(nextOpen)
    },
    [onOpenChange],
  )
  const handleEditStart = useCallback(() => {
    setIsEditingField(true)
  }, [])
  const handleEditEnd = useCallback(() => {
    setIsEditingField(false)
  }, [])

  function handleEscapeKeyDown(event: KeyboardEvent) {
    if (!isEditingField) return
    event.preventDefault()
  }

  const details = (
    <ResponsiveOverlay
      open={open}
      onOpenChange={handleOpenChange}
      onEscapeKeyDown={handleEscapeKeyDown}
      title={t("payments.details.title")}
      description={description}
    >
      {isLoading ? (
        <PaymentDetailsLoading />
      ) : hasPaymentDetails ? (
        <Flex direction="column" gap="4">
          <Flex direction="column" gap="4">
            <PaymentDateField
              bookId={bookId}
              paymentId={payment.id}
              date={payment.date}
              disabled={isEditingField}
              onEditStart={handleEditStart}
              onEditEnd={handleEditEnd}
            />
            <AmountField
              bookId={bookId}
              paymentId={payment.id}
              amount={payment.amount}
              disabled={isEditingField}
              onEditStart={handleEditStart}
              onEditEnd={handleEditEnd}
            />
            <CategoryField
              bookId={bookId}
              paymentId={payment.id}
              categoryId={payment.category?.id ?? null}
              categoryName={payment.category?.name ?? t("payments.category.none")}
              disabled={isEditingField}
              onEditStart={handleEditStart}
              onEditEnd={handleEditEnd}
            />
            <NoteField
              bookId={bookId}
              paymentId={payment.id}
              note={payment.note}
              disabled={isEditingField}
              onEditStart={handleEditStart}
              onEditEnd={handleEditEnd}
            />
          </Flex>
          <Separator size="4" />
          <Flex justify="end" pt="2">
            <Button
              color="red"
              variant="soft"
              onClick={() => setPaymentPendingDelete(toPayment(payment))}
            >
              {t("payments.details.delete")}
            </Button>
          </Flex>
        </Flex>
      ) : null}
    </ResponsiveOverlay>
  )

  return (
    <>
      {details}
      <DeletePaymentModal
        bookId={bookId}
        open={paymentPendingDelete !== null}
        payment={paymentPendingDelete}
        onClose={() => setPaymentPendingDelete(null)}
        onSuccess={() => handleOpenChange(false)}
      />
    </>
  )
}

function PaymentDetailsLoading() {
  const { t } = useTranslation()

  return (
    <Flex aria-label={t("payments.details.loadingAria")} direction="column" gap="4">
      <LoadingField label={t("date.label")} />
      <LoadingField label={t("amount.label")} />
      <LoadingField label={t("payments.category.label")} />
      <LoadingField label={t("payments.note.label")} />
      <Separator size="4" decorative />
      <Flex justify="end" pt="2">
        <Skeleton>
          <Button variant="soft" disabled>
            {t("payments.details.delete")}
          </Button>
        </Skeleton>
      </Flex>
    </Flex>
  )
}

function LoadingField({ label }: { label: string }) {
  const { t } = useTranslation()

  return (
    <Flex direction="column" gap="2">
      <Text as="p" size="2" weight="bold">
        {label}
      </Text>
      <Skeleton>
        <Flex minHeight={{ initial: "44px", sm: "var(--control-2)" }} py="1">
          <Text size="4">{t("payments.details.loading")}</Text>
        </Flex>
      </Skeleton>
    </Flex>
  )
}

function toPayment(payment: PaymentDetails): Payment {
  return {
    id: payment.id,
    categoryId: payment.category?.id ?? null,
    note: payment.note,
    amount: payment.amount,
    date: payment.date,
    bookId: payment.bookId,
    createdDate: payment.createdDate,
    updatedDate: payment.updatedDate,
  }
}

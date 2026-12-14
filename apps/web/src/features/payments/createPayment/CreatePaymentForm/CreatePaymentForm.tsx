import { useForm } from "@tanstack/react-form"
import { type Ref, useCallback, useImperativeHandle, useRef } from "react"
import { useTranslation } from "react-i18next"

import { CancelButton } from "../../../../components/buttons/CancelButton"
import { SubmitButton } from "../../../../components/buttons/SubmitButton"
import { Checkbox } from "../../../../components/inputs/Checkbox"
import { Flex } from "../../../../components/layout/Layout"
import { getErrorMessages } from "../../../../utils/getErrorMessages"
import { paymentFormSubmitSchema } from "../../paymentFormSchema"
import { AmountField } from "../AmountField/AmountField"
import { CategoryField } from "../CategoryField"
import {
  createPaymentDefaultValues,
  mapSubmitFormValuesToPaymentWriteInput,
} from "../createPaymentFormAdapters"
import type { FrequentPayment } from "../frequentPayment"
import { FrequentPaymentSuggestions } from "../FrequentPaymentSuggestions"
import { NoteField } from "../NoteField"
import { PaymentDateField } from "../PaymentDateField"
import { useCreatePayment } from "../useCreatePayment"

interface CreatePaymentFormHandle {
  reset: () => void
  canCloseOnEscape: () => boolean
}

interface CreatePaymentFormProps {
  bookId: number
  onSuccess?: () => void
  onError?: (error?: Error) => void
  onCancel: () => void
  ref?: Ref<CreatePaymentFormHandle>
  continuousMode?: boolean
  onContinuousModeChange?: (checked: boolean) => void
}

export function CreatePaymentForm({
  bookId,
  onSuccess,
  onError,
  onCancel,
  ref,
  continuousMode,
  onContinuousModeChange,
}: CreatePaymentFormProps) {
  const { createPayment, isPending } = useCreatePayment(bookId, onSuccess, onError)
  const { t } = useTranslation()
  const categoryOpen = useRef(false)
  const defaultValues = createPaymentDefaultValues()

  const form = useForm({
    defaultValues,
    validators: {
      onSubmit: paymentFormSubmitSchema,
    },
    onSubmit: async ({ value }) => {
      const parsedValue = paymentFormSubmitSchema.parse(value)
      try {
        await createPayment(mapSubmitFormValuesToPaymentWriteInput(parsedValue))
      } catch {
        // 作成失敗時の通知は useCreatePayment の onError に委ねる。
      }
    },
  })

  useImperativeHandle(
    ref,
    () => ({
      reset: () => form.reset(),
      canCloseOnEscape: () =>
        !categoryOpen.current &&
        form.state.isDefaultValue &&
        !form.state.isSubmitting &&
        !isPending,
    }),
    [form, isPending],
  )

  const handleCancel = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      event.preventDefault()
      onCancel()
    },
    [onCancel],
  )

  const handleFrequentPaymentSelect = useCallback(
    (payment: FrequentPayment) => {
      form.setFieldValue("note", payment.note)
      form.setFieldValue("amount", String(payment.amount))
      form.setFieldValue("category", payment.categoryId === null ? "" : String(payment.categoryId))
    },
    [form],
  )

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        e.stopPropagation()
        void form.handleSubmit()
      }}
    >
      <Flex direction="column" gap="3">
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
            gap: "var(--space-3)",
          }}
        >
          <form.Field name="date">
            {(field) => {
              const isValid = field.state.meta.isValid
              const errorMessages = getErrorMessages(field.state.meta.errors)
              return (
                <PaymentDateField
                  value={field.state.value}
                  onChange={(date) => field.handleChange(date)}
                  error={!isValid}
                  messages={errorMessages}
                />
              )
            }}
          </form.Field>
          <form.Field name="amount">
            {(field) => {
              const isValid = field.state.meta.isValid
              const errorMessages = getErrorMessages(field.state.meta.errors)
              return (
                <AmountField
                  value={field.state.value}
                  onChange={(amount) => field.handleChange(amount)}
                  error={!isValid}
                  messages={errorMessages}
                  autoFocus
                />
              )
            }}
          </form.Field>
        </div>
        <form.Field name="category">
          {(field) => {
            const isValid = field.state.meta.isValid
            const errorMessages = getErrorMessages(field.state.meta.errors)
            return (
              <CategoryField
                value={field.state.value}
                onOpenChange={(open) => {
                  categoryOpen.current = open
                }}
                onChange={(category) => field.handleChange(category)}
                error={!isValid}
                messages={errorMessages}
              />
            )
          }}
        </form.Field>
        <form.Field name="note">
          {(field) => {
            const isValid = field.state.meta.isValid
            const errorMessages = getErrorMessages(field.state.meta.errors)
            return (
              <form.Subscribe selector={(state) => state.isSubmitting}>
                {(isSubmitting) => (
                  <NoteField
                    bookId={bookId}
                    disabled={isSubmitting}
                    value={field.state.value}
                    onChange={(note) => field.handleChange(note)}
                    error={!isValid}
                    messages={errorMessages}
                  />
                )}
              </form.Subscribe>
            )
          }}
        </form.Field>
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(isSubmitting) => (
            <FrequentPaymentSuggestions
              bookId={bookId}
              disabled={isSubmitting}
              onSelect={handleFrequentPaymentSelect}
            />
          )}
        </form.Subscribe>
      </Flex>
      <Flex mt="4" gap="3" align="center" justify={onContinuousModeChange ? "between" : "end"}>
        {onContinuousModeChange ? (
          <Checkbox
            label={t("payments.create.continue")}
            checked={continuousMode ?? false}
            onCheckedChange={onContinuousModeChange}
          />
        ) : null}
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(isSubmitting) => (
            <Flex gap="3" flexShrink="0" justify="end">
              <CancelButton size="largeOnMobile" disabled={isSubmitting} onClick={handleCancel} />
              <SubmitButton size="largeOnMobile" loading={isSubmitting}>
                {t("common.create")}
              </SubmitButton>
            </Flex>
          )}
        </form.Subscribe>
      </Flex>
    </form>
  )
}

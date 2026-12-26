import { useForm } from "@tanstack/react-form"
import { useCallback, useState } from "react"
import { useTranslation } from "react-i18next"

import { CancelButton } from "../../../../components/buttons/CancelButton"
import { SubmitButton } from "../../../../components/buttons/SubmitButton"
import { Callout } from "../../../../components/feedbacks/Callout"
import { Flex } from "../../../../components/layout/Layout"
import { translateMessage } from "../../../../i18n/translateMessage"
import { CATEGORY_PIN_LIMIT, categoryPinLimitErrorMessage } from "../../categoryPinLimitError"
import { CategoryFormFields } from "../../components/CategoryFormFields"
import { CategoryRefreshError } from "../../queryKeys"
import { toCategoryCreateErrorMessage } from "../categoryCreateError"
import { categoryCreateSchema, type CategoryCreateFormValues } from "../categoryCreateSchema"
import { useCreateCategory } from "../useCreateCategory"

const defaultValues: CategoryCreateFormValues = {
  name: "",
  emoji: "",
  budgetAmount: "",
  pinned: false,
}

interface CreateCategoryFormProps {
  currentPinnedCount?: number
  onSuccess?: () => void
  onCancel: () => void
}

export function CreateCategoryForm({
  currentPinnedCount = 0,
  onSuccess,
  onCancel,
}: CreateCategoryFormProps) {
  const { t } = useTranslation()
  const { createCategory, isPending } = useCreateCategory()
  const [submitErrorMessage, setSubmitErrorMessage] = useState<string | undefined>()
  const refreshFailed = submitErrorMessage === "categories.refreshFailed"

  const form = useForm({
    defaultValues,
    validators: {
      onSubmit: categoryCreateSchema,
    },
    onSubmit: async ({ value }) => {
      if (isPending) return

      const parsedValue = categoryCreateSchema.parse(value)

      try {
        setSubmitErrorMessage(undefined)
        if (parsedValue.pinned && currentPinnedCount >= CATEGORY_PIN_LIMIT) {
          setSubmitErrorMessage(categoryPinLimitErrorMessage)
          return
        }

        await createCategory(parsedValue)
        form.reset()
        onSuccess?.()
      } catch (error) {
        setSubmitErrorMessage(
          error instanceof CategoryRefreshError
            ? "categories.refreshFailed"
            : toCategoryCreateErrorMessage(error),
        )
      }
    },
  })

  const handleCancel = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      event.preventDefault()
      if (isPending) return

      onCancel()
    },
    [isPending, onCancel],
  )

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        event.stopPropagation()
        setSubmitErrorMessage(undefined)
        void form.handleSubmit()
      }}
    >
      <Flex direction="column" gap="4">
        {submitErrorMessage ? (
          <Callout aria-live="polite">{translateMessage(t, submitErrorMessage)}</Callout>
        ) : null}
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(isSubmitting) => (
            <form.Field name="name">
              {(nameField) => (
                <form.Field name="budgetAmount">
                  {(budgetField) => (
                    <form.Field name="pinned">
                      {(pinnedField) => (
                        <form.Field name="emoji">
                          {(emojiField) => (
                            <CategoryFormFields
                              name={nameField.state.value}
                              nameErrors={nameField.state.meta.errors}
                              emoji={emojiField.state.value ?? ""}
                              emojiErrors={emojiField.state.meta.errors}
                              onEmojiChange={(value) => {
                                emojiField.handleChange(value)
                                setSubmitErrorMessage(undefined)
                              }}
                              budgetAmount={budgetField.state.value}
                              budgetErrors={budgetField.state.meta.errors}
                              pinned={pinnedField.state.value}
                              disabled={isSubmitting || isPending || refreshFailed}
                              onNameChange={(name) => {
                                nameField.handleChange(name)
                                setSubmitErrorMessage(undefined)
                              }}
                              onBudgetAmountChange={(budgetAmount) => {
                                budgetField.handleChange(budgetAmount)
                                setSubmitErrorMessage(undefined)
                              }}
                              onPinnedChange={(pinned) => {
                                pinnedField.handleChange(pinned)
                                setSubmitErrorMessage(undefined)
                              }}
                            />
                          )}
                        </form.Field>
                      )}
                    </form.Field>
                  )}
                </form.Field>
              )}
            </form.Field>
          )}
        </form.Subscribe>
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(isSubmitting) => (
            <Flex gap="3" justify="end">
              <CancelButton disabled={isSubmitting || isPending} onClick={handleCancel} />
              <SubmitButton disabled={refreshFailed} loading={isSubmitting || isPending}>
                {t("common.create")}
              </SubmitButton>
            </Flex>
          )}
        </form.Subscribe>
      </Flex>
    </form>
  )
}

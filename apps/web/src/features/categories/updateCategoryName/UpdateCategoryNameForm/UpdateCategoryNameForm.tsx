import { useForm } from "@tanstack/react-form"
import { useCallback, useState } from "react"
import { useTranslation } from "react-i18next"
import * as z from "zod"

import { CancelButton } from "../../../../components/buttons/CancelButton"
import { SubmitButton } from "../../../../components/buttons/SubmitButton"
import { Callout } from "../../../../components/feedbacks/Callout"
import { Flex } from "../../../../components/layout/Layout"
import { optionalAmountFieldSchema } from "../../../../domain/amount"
import { translateMessage } from "../../../../i18n/translateMessage"
import { CATEGORY_PIN_LIMIT, categoryPinLimitErrorMessage } from "../../categoryPinLimitError"
import { categoryEmojiSchema, categoryNameSchema } from "../../categorySchema"
import { CategoryFormFields } from "../../components/CategoryFormFields"
import { CategoryRefreshError } from "../../queryKeys"
import { toCategoryNameUpdateErrorMessage } from "../categoryNameUpdateError"
import { useUpdateCategoryName } from "../useUpdateCategoryName"

const updateCategoryNameFormSubmitSchema = z.object({
  name: categoryNameSchema,
  emoji: categoryEmojiSchema,
  budgetAmount: optionalAmountFieldSchema,
  pinned: z.boolean(),
})

interface UpdateCategoryNameFormValues {
  name: string
  emoji: string
  budgetAmount: string | number | undefined
  pinned: boolean
}

interface UpdateCategoryNameFormProps {
  category: {
    id: number
    name: string
    emoji?: string | null
    pinned: boolean
    budgetStatus?: "amount" | "none" | "unset"
    budgetAmount?: number | null
  }
  currentPinnedCount?: number
  onSuccess?: () => void
  onCancel: () => void
}

export function UpdateCategoryNameForm({
  category,
  currentPinnedCount = 0,
  onSuccess,
  onCancel,
}: UpdateCategoryNameFormProps) {
  const { t } = useTranslation()
  const { updateCategoryName, isPending } = useUpdateCategoryName()
  const [submitErrorMessage, setSubmitErrorMessage] = useState<string | undefined>()
  const refreshFailed = submitErrorMessage === "categories.refreshFailed"
  const defaultValues: UpdateCategoryNameFormValues = {
    name: category.name,
    emoji: category.emoji ?? "",
    budgetAmount: category.budgetStatus === "amount" ? String(category.budgetAmount ?? "") : "",
    pinned: category.pinned,
  }

  const form = useForm({
    defaultValues,
    validators: {
      onSubmit: updateCategoryNameFormSubmitSchema,
    },
    onSubmit: async ({ value }) => {
      if (isPending) return

      const parsedValue = updateCategoryNameFormSubmitSchema.parse(value)

      try {
        setSubmitErrorMessage(undefined)
        const nameChanged = parsedValue.name !== category.name
        const emojiChanged = parsedValue.emoji !== defaultValues.emoji
        const pinChanged = parsedValue.pinned !== category.pinned
        const pinningNewCategory = !category.pinned && parsedValue.pinned
        const budgetAction = resolveBudgetAction({
          initialStatus: category.budgetStatus ?? "unset",
          initialAmount: category.budgetAmount ?? null,
          nextAmount: parsedValue.budgetAmount,
        })

        if (pinningNewCategory && currentPinnedCount >= CATEGORY_PIN_LIMIT) {
          setSubmitErrorMessage(categoryPinLimitErrorMessage)
          return
        }

        if (nameChanged || emojiChanged || pinChanged || budgetAction !== "keep") {
          await updateCategoryName({
            categoryId: category.id,
            name: parsedValue.name,
            emoji: emojiChanged ? parsedValue.emoji : undefined,
            pinned: parsedValue.pinned,
            budgetAmount: budgetAction === "set" ? (parsedValue.budgetAmount ?? null) : null,
            budgetAction,
          })
        }

        onSuccess?.()
      } catch (error) {
        setSubmitErrorMessage(
          error instanceof CategoryRefreshError
            ? "categories.refreshFailed"
            : toCategoryNameUpdateErrorMessage(error),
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
                              emoji={emojiField.state.value}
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
                {t("common.save")}
              </SubmitButton>
            </Flex>
          )}
        </form.Subscribe>
      </Flex>
    </form>
  )
}

function resolveBudgetAction({
  initialStatus,
  initialAmount,
  nextAmount,
}: {
  initialStatus: "amount" | "none" | "unset"
  initialAmount: number | null
  nextAmount: number | undefined
}): "keep" | "set" | "unset" {
  if (nextAmount === undefined) {
    return initialStatus === "amount" ? "unset" : "keep"
  }

  if (initialStatus === "amount" && initialAmount === nextAmount) {
    return "keep"
  }

  return "set"
}

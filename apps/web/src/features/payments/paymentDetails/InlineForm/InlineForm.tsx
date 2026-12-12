import type { KeyboardEvent, ReactNode, SubmitEvent } from "react"

import { CancelButton } from "../../../../components/buttons/CancelButton"
import { FieldMessages } from "../../../../components/inputs/BaseField"
import { Flex } from "../../../../components/layout/Layout"
import { SubmitIconButton } from "../SubmitIconButton"

import styles from "./InlineForm.module.css"

interface InlineFormProps {
  children: ReactNode
  onSubmit?: () => void | Promise<void>
  onCancel?: () => void
  saving?: boolean
  submitLabel?: string
  messages?: string[]
}

export function InlineForm({
  children,
  onSubmit,
  onCancel,
  saving = false,
  submitLabel,
  messages,
}: InlineFormProps) {
  function handleKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    if (event.key !== "Escape") return

    // 候補を開いている間は Combobox が先に Escape を処理する。
    if (
      event.target instanceof Element &&
      event.target.matches('[role="combobox"][aria-expanded="true"]')
    )
      return

    event.preventDefault()
    event.stopPropagation()
    if (!saving) {
      onCancel?.()
    }
  }

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    event.stopPropagation()
    void onSubmit?.()
  }

  return (
    <form onKeyDownCapture={handleKeyDown} onSubmit={handleSubmit}>
      {submitLabel ? (
        <Flex className={styles.form}>
          <Flex direction="column" gap="1" flexGrow="1" minWidth="0">
            {children}
            <FieldMessages error messages={messages} />
          </Flex>
          <Flex gap="3" justify="end" align="start" className={styles.actions}>
            <div className={styles.cancel}>
              <CancelButton size="3" onClick={onCancel} disabled={saving} />
            </div>
            <SubmitIconButton ariaLabel={submitLabel} loading={saving} showMobileLabel />
          </Flex>
        </Flex>
      ) : (
        children
      )}
    </form>
  )
}

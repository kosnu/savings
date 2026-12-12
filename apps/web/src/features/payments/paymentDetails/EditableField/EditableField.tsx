import { Button } from "@base-ui/react/button"
import { Pencil1Icon } from "@radix-ui/react-icons"
import type { ReactNode } from "react"

import { BaseField, FieldLabel, FieldMessages } from "../../../../components/inputs/BaseField"

import styles from "./EditableField.module.css"

interface EditableFieldProps {
  label: ReactNode
  htmlFor?: string
  required?: boolean
  editing: boolean
  disabled?: boolean
  view: ReactNode
  editor: ReactNode
  editButtonLabel: string
  onEdit?: () => void
  error?: boolean
  messages?: string[]
}

export function EditableField({
  label,
  htmlFor,
  required = false,
  editing,
  disabled = false,
  view,
  editor,
  editButtonLabel,
  onEdit,
  error = false,
  messages,
}: EditableFieldProps) {
  return (
    <BaseField gap="2">
      <FieldLabel htmlFor={htmlFor} required={required}>
        {label}
      </FieldLabel>
      {editing ? (
        <>
          {editor}
          <FieldMessages error={error} messages={messages} />
        </>
      ) : (
        <Button
          className={styles.edit}
          aria-label={editButtonLabel}
          disabled={disabled}
          onClick={onEdit}
        >
          <span className={styles.value}>{view}</span>
          <Pencil1Icon aria-hidden className={styles.icon} />
        </Button>
      )}
    </BaseField>
  )
}

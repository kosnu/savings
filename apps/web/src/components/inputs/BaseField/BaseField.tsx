import { Fragment, type ReactNode } from "react"
import { useTranslation } from "react-i18next"

import { translateMessage } from "../../../i18n/translateMessage"
import { Flex } from "../../layout/Layout"
import { Text } from "../../misc/Typography"

import styles from "./BaseField.module.css"

export type BaseFieldProps = {
  children?: ReactNode
  width?: string
  maxWidth?: string
  pb?: "1"
  gap?: "1" | "2"
}

export function BaseField({ children, maxWidth, pb, ...props }: BaseFieldProps) {
  return (
    <Flex
      direction="column"
      gap="1"
      style={{ maxWidth, paddingBottom: pb && "var(--space-1)" }}
      {...props}
    >
      {children}
    </Flex>
  )
}

export type FieldLabelProps = {
  children: ReactNode
  htmlFor?: string
  required?: boolean
}

export function FieldLabel({ children, htmlFor, required = false, ...props }: FieldLabelProps) {
  return (
    <Text as="label" htmlFor={htmlFor} size="2" weight="bold" {...props}>
      {children}
      {required && (
        <Text as="span" size="2" weight="bold" color="red" className={styles.required}>
          *
        </Text>
      )}
    </Text>
  )
}

export interface FieldMessagesProps {
  error?: boolean
  messages?: string[]
}

export function FieldMessages({ error, messages }: FieldMessagesProps) {
  const { t } = useTranslation()

  if (!messages || messages.length === 0) {
    return null
  }

  return (
    <Text as="span" size="1" color={error ? "red" : undefined}>
      {messages.map((message, index) => (
        <Fragment key={message}>
          {index > 0 && <br />}
          {translateMessage(t, message)}
        </Fragment>
      ))}
    </Text>
  )
}

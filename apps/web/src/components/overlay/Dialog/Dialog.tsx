import { Dialog as Primitive } from "@base-ui/react/dialog"
import type { ComponentProps, CSSProperties } from "react"

import styles from "./Dialog.module.css"

function Content({
  children,
  className,
  maxWidth = "600px",
  style,
  ...props
}: Omit<ComponentProps<typeof Primitive.Popup>, "style" | "className"> & {
  style?: CSSProperties
  maxWidth?: string
  className?: string
}) {
  return (
    <Primitive.Portal>
      <Primitive.Backdrop className={styles.backdrop} />
      <Primitive.Popup
        className={[styles.popup, className].filter(Boolean).join(" ")}
        style={{ maxWidth, ...style }}
        {...props}
      >
        {children}
      </Primitive.Popup>
    </Primitive.Portal>
  )
}

function Title({
  className,
  ...props
}: ComponentProps<typeof Primitive.Title> & { className?: string }) {
  return (
    <Primitive.Title {...props} className={[styles.title, className].filter(Boolean).join(" ")} />
  )
}

function Description({
  className,
  size = "3",
  mb,
  style,
  ...props
}: Omit<ComponentProps<typeof Primitive.Description>, "style" | "className"> & {
  style?: CSSProperties
  size?: string
  mb?: string
  className?: string
}) {
  const descriptionStyle: CSSProperties = {
    fontSize: `var(--font-size-${size})`,
    lineHeight: `var(--line-height-${size})`,
    marginBottom: mb ? `var(--space-${mb})` : undefined,
    ...style,
  }
  return (
    <Primitive.Description
      {...props}
      className={[styles.description, className].filter(Boolean).join(" ")}
      style={descriptionStyle}
    />
  )
}

export const Dialog = {
  Root: Primitive.Root,
  Trigger: Primitive.Trigger,
  Close: Primitive.Close,
  Content,
  Title,
  Description,
}

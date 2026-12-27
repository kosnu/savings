import { Input } from "@base-ui/react/input"
import type { ComponentProps, ReactNode } from "react"

import type { ControlSize } from "../../controlSize"

import sizes from "../../controlSize.module.css"
import styles from "./TextField.module.css"

export function TextField({
  size = "2",
  className,
  leadingIcon,
  ...props
}: Omit<ComponentProps<"input">, "size" | "children"> & {
  size?: ControlSize
  leadingIcon?: ReactNode
  render?: ComponentProps<typeof Input>["render"]
}) {
  const input = (
    <Input
      {...props}
      data-size={size}
      className={[sizes.control, sizes.field, styles.input, className].filter(Boolean).join(" ")}
    />
  )

  if (!leadingIcon) return input

  return (
    <div className={styles.withIcon}>
      <span className={styles.leadingIcon} aria-hidden="true">
        {leadingIcon}
      </span>
      {input}
    </div>
  )
}

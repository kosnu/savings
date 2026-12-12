import { ExclamationTriangleIcon } from "@radix-ui/react-icons"
import type { ComponentProps } from "react"

import styles from "./Callout.module.css"

export function Callout({
  className,
  children,
  ...props
}: Pick<ComponentProps<"div">, "className" | "children" | "aria-live">) {
  return (
    <div {...props} role="alert" className={[styles.callout, className].filter(Boolean).join(" ")}>
      <ExclamationTriangleIcon aria-hidden className={styles.icon} />
      <div>{children}</div>
    </div>
  )
}

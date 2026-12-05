import { Input } from "@base-ui/react/input"
import type { ComponentProps, CSSProperties, ReactNode } from "react"

import type { Responsive } from "../../layout/Layout"

import styles from "./TextField.module.css"

type InputSize = Responsive<"1" | "2" | "3">

export function TextField({
  size = "2",
  className,
  leadingIcon,
  style,
  ...props
}: Omit<ComponentProps<"input">, "size" | "children"> & {
  size?: InputSize
  leadingIcon?: ReactNode
}) {
  const initial = typeof size === "string" ? size : (size.initial ?? "2")
  const sm = typeof size === "object" ? size.sm : undefined
  const inputRadius = (value: string) => `var(--radius-${value === "3" ? "3" : "2"})`
  const inputPadding = (value: string) => (value === "1" ? "6px" : `var(--space-${value})`)
  const css: CSSProperties & { [key: `--${string}`]: string | undefined } = {
    "--input-height": `var(--control-${initial})`,
    "--input-gap": leadingIcon ? "var(--space-2)" : "0px",
    "--input-radius": inputRadius(initial),
    "--input-padding": inputPadding(initial),
    "--input-radius-sm": sm ? inputRadius(sm) : undefined,
    "--input-padding-sm": sm ? inputPadding(sm) : undefined,
    "--input-font": `var(--control-font-${initial})`,
    "--input-height-sm": sm ? `var(--control-${sm})` : undefined,
    "--input-font-sm": sm ? `var(--control-font-${sm})` : undefined,
    ...style,
  }
  return (
    <div
      data-text-input=""
      className={[styles.inputBox, className].filter(Boolean).join(" ")}
      style={css}
    >
      {leadingIcon && (
        <span className={styles.leadingIcon} aria-hidden="true">
          {leadingIcon}
        </span>
      )}
      <Input className={styles.input} {...props} />
    </div>
  )
}

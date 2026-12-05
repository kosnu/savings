import { Button as Primitive } from "@base-ui/react/button"
import { isValidElement, type ComponentProps, type CSSProperties } from "react"

import type { Responsive } from "../../layout/Layout"

import styles from "./ActionButton.module.css"

export type ButtonProps = Omit<
  ComponentProps<typeof Primitive>,
  "size" | "color" | "className" | "style"
> & {
  size?: Responsive<string>
  color?: string
  variant?: "solid" | "soft" | "surface" | "outline" | "ghost"
  radius?: string
  highContrast?: boolean
  loading?: boolean
  asChild?: boolean
  className?: string
  style?: CSSProperties
}

export function Button({
  size = "2",
  color = "accent",
  variant = "solid",
  radius,
  highContrast,
  loading,
  disabled,
  asChild,
  children,
  className,
  style,
  ...props
}: ButtonProps) {
  const render = asChild && isValidElement(children) ? children : undefined
  const dimension = (value: string) => `var(--control-${value})`
  const fontSize = (value: string) => `var(--control-font-${value})`
  const css: CSSProperties & { [key: `--${string}`]: string | undefined } = {
    "--button-height": dimension(typeof size === "string" ? size : (size.initial ?? "2")),
    "--button-font-size": fontSize(typeof size === "string" ? size : (size.initial ?? "2")),
    "--button-height-sm": typeof size === "object" && size.sm ? dimension(size.sm) : undefined,
    "--button-font-size-sm": typeof size === "object" && size.sm ? fontSize(size.sm) : undefined,
    "--button-soft": `var(--${color}-a3)`,
    "--button-hover": `var(--${color}-a4)`,
    "--button-border": `var(--${color}-a7)`,
    "--button-ink": `var(--${color}-11)`,
    "--button-solid": `var(--${color}-${highContrast ? "12" : "9"})`,
    "--button-on-solid": highContrast
      ? "var(--color-background)"
      : `var(--${color}-contrast, white)`,
    borderRadius: radius === "full" ? "9999px" : undefined,
    ...style,
  }
  return (
    <Primitive
      render={render}
      nativeButton={!render}
      disabled={Boolean(disabled) || Boolean(loading)}
      aria-busy={loading}
      role={render ? "link" : undefined}
      data-accent-color={color}
      data-variant={variant}
      className={[styles.button, className].filter(Boolean).join(" ")}
      {...props}
      style={css}
    >
      {render ? undefined : children}
    </Primitive>
  )
}

export function IconButton({ className, ...props }: ButtonProps) {
  return <Button {...props} className={[styles.icon, className].filter(Boolean).join(" ")} />
}

export function Spinner({ "aria-label": label }: { "aria-label"?: string }) {
  return (
    <span
      className={styles.spinner}
      data-spinner=""
      aria-label={label}
      aria-hidden={!label || undefined}
    />
  )
}

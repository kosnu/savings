import { Button as Primitive } from "@base-ui/react/button"
import {
  cloneElement,
  isValidElement,
  type ComponentProps,
  type CSSProperties,
  type ReactNode,
} from "react"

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
  const render =
    asChild && isValidElement<{ children?: ReactNode }>(children) ? children : undefined
  const label = render ? render.props.children : children
  const content = loading ? (
    <>
      <span className={styles.loadingLabel}>{label}</span>
      <span className={styles.loadingIndicator}>
        <Spinner />
      </span>
    </>
  ) : (
    label
  )
  const initial = typeof size === "string" ? size : (size.initial ?? "2")
  const sm = typeof size === "object" ? size.sm : undefined
  const padding = (value: string) => `var(--space-${Number(value) + 1})`
  const gap = (value: string) => `var(--space-${value === "4" ? "3" : value})`
  const iconPadding = (value: string) =>
    ({ "1": "4px", "2": "6px", "3": "8px", "4": "12px" })[value]
  const buttonRadius = (value: string) => `var(--radius-${value})`
  const dimension = (value: string) => `var(--control-${value})`
  const fontSize = (value: string) => `var(--control-font-${value})`
  const css: CSSProperties & { [key: `--${string}`]: string | undefined } = {
    "--icon-padding": iconPadding(initial),
    "--button-height": dimension(initial),
    "--button-font-size": fontSize(initial),
    "--button-height-sm": sm ? dimension(sm) : undefined,
    "--button-font-size-sm": sm ? fontSize(sm) : undefined,
    "--button-padding": padding(initial),
    "--button-padding-sm": sm ? padding(sm) : undefined,
    "--button-gap": gap(initial),
    "--button-gap-sm": sm ? gap(sm) : undefined,
    "--button-radius": buttonRadius(initial),
    "--button-radius-sm": sm ? buttonRadius(sm) : undefined,
    "--button-line-height": `var(--line-height-${initial})`,
    "--button-line-height-sm": sm ? `var(--line-height-${sm})` : undefined,
    "--button-spacing": `var(--letter-spacing-${initial})`,
    "--button-spacing-sm": sm ? `var(--letter-spacing-${sm})` : undefined,
    "--button-soft": `var(--${color}-a3)`,
    "--button-hover": `var(--${color}-a4)`,
    "--button-border": `var(--${color}-a7)`,
    "--button-ink": highContrast ? `var(--${color}-12)` : `var(--${color}-a11, var(--${color}-11))`,
    "--button-focus": `var(--${color}-8, var(--focus-8))`,
    "--button-solid": `var(--${color}-${highContrast ? "12" : "9"})`,
    "--button-on-solid": highContrast
      ? "var(--color-background)"
      : `var(--${color}-contrast, white)`,
    borderRadius: radius === "full" ? "9999px" : undefined,
    ...style,
  }
  return (
    <Primitive
      render={render && loading ? cloneElement(render, undefined, content) : render}
      nativeButton={!render}
      disabled={Boolean(disabled) || Boolean(loading)}
      aria-busy={loading}
      role={render ? "link" : undefined}
      data-accent-color={color}
      data-variant={variant}
      className={[styles.button, loading && styles.loading, className].filter(Boolean).join(" ")}
      {...props}
      style={css}
    >
      {render ? undefined : content}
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
    >
      {Array.from({ length: 8 }, (_, index) => {
        const leafStyle: CSSProperties & { "--spinner-rest-opacity": number } = {
          "--spinner-rest-opacity": 1 - (index === 0 ? 0 : (8 - index) * (0.75 / 8)),
          rotate: `${index * 45}deg`,
          animationDelay: `${(index - 8) * 100}ms`,
        }
        return <span key={index} className={styles.spinnerLeaf} style={leafStyle} />
      })}
    </span>
  )
}

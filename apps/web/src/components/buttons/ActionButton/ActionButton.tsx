import { Button as Primitive } from "@base-ui/react/button"
import type { ComponentProps, CSSProperties } from "react"

import type { ControlSize } from "../../controlSize"

import sizes from "../../controlSize.module.css"
import styles from "./ActionButton.module.css"

export type ButtonProps = Omit<ComponentProps<typeof Primitive>, "color" | "className"> & {
  size?: ControlSize
  color?: "accent" | "gray" | "red"
  variant?: "solid" | "soft" | "outline" | "ghost"
  loading?: boolean
  className?: string
}

export function Button({
  size = "2",
  color = "accent",
  variant = "solid",
  loading,
  disabled,
  children,
  className,
  ...props
}: ButtonProps) {
  return (
    <Primitive
      {...props}
      disabled={Boolean(disabled) || Boolean(loading)}
      aria-busy={props["aria-busy"] ?? loading}
      data-accent-color={color}
      data-variant={variant}
      data-size={size}
      className={[sizes.control, styles.button, className].filter(Boolean).join(" ")}
    >
      {loading ? (
        <>
          <span className={styles.loadingLabel}>{children}</span>
          <Spinner />
        </>
      ) : (
        children
      )}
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

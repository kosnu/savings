import { useRender } from "@base-ui/react/use-render"
import { isValidElement, type ComponentProps, type ReactNode } from "react"

import styles from "./Surface.module.css"

type SurfaceProps = Omit<ComponentProps<"div">, "color"> & {
  size?: string
  color?: string
  variant?: string
}

export function Card({
  size = "2",
  variant,
  asChild,
  children,
  className,
  style,
  ...props
}: SurfaceProps & { asChild?: boolean }) {
  const render = asChild && isValidElement(children) ? children : undefined
  return useRender({
    defaultTagName: "div",
    render,
    props: {
      ...props,
      children: render ? undefined : children,
      "data-variant": variant,
      className: [styles.card, className].filter(Boolean).join(" "),
      style: { "--card-padding": `var(--space-${Number(size) + 2})`, ...style },
    },
  })
}

export function Badge({
  size = "2",
  color = "accent",
  variant,
  className,
  style,
  ...props
}: Omit<ComponentProps<"span">, "color"> & Pick<SurfaceProps, "color" | "size" | "variant">) {
  return (
    <span
      {...props}
      data-variant={variant}
      data-accent-color={color}
      className={[styles.badge, className].filter(Boolean).join(" ")}
      style={{
        fontSize: `var(--font-size-${size === "1" ? "1" : "2"})`,
        color: `var(--${color}-11)`,
        background: `var(--${color}-a3)`,
        ...style,
      }}
    />
  )
}

export function Separator({
  size = "1",
  orientation = "horizontal",
  decorative,
  className,
  ...props
}: ComponentProps<"span"> & {
  size?: string
  orientation?: "horizontal" | "vertical"
  decorative?: boolean
}) {
  return (
    <span
      {...props}
      role={decorative ? "none" : "separator"}
      aria-orientation={decorative ? undefined : orientation}
      data-size={size}
      className={[styles.separator, className].filter(Boolean).join(" ")}
    />
  )
}

export function Skeleton({
  loading = true,
  className,
  children,
  width,
  height,
  style,
  ...props
}: ComponentProps<"span"> & { loading?: boolean; width?: string; height?: string }): ReactNode {
  if (!loading) return children
  return (
    <span
      {...props}
      aria-hidden="true"
      className={[styles.skeleton, className].filter(Boolean).join(" ")}
      style={{ width, height, ...style }}
    >
      {children}
    </span>
  )
}

function CalloutRoot({
  color = "accent",
  size = "2",
  variant,
  className,
  style,
  ...props
}: SurfaceProps) {
  return (
    <div
      {...props}
      data-variant={variant}
      data-accent-color={color}
      className={[styles.callout, className].filter(Boolean).join(" ")}
      style={{
        background: `var(--${color}-a3)`,
        color: `var(--${color}-11)`,
        fontSize: `var(--font-size-${size})`,
        ...style,
      }}
    />
  )
}

function CalloutIcon({ className, ...props }: ComponentProps<"span">) {
  return <span {...props} className={[styles.calloutIcon, className].filter(Boolean).join(" ")} />
}

function CalloutText({ className, ...props }: ComponentProps<"div">) {
  return <div {...props} className={[styles.calloutText, className].filter(Boolean).join(" ")} />
}

export const Callout = { Root: CalloutRoot, Icon: CalloutIcon, Text: CalloutText }

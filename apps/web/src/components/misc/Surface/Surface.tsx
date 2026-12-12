import { Separator as Primitive } from "@base-ui/react/separator"
import { useRender } from "@base-ui/react/use-render"
import { isValidElement, type ComponentProps, type ReactNode } from "react"

import styles from "./Surface.module.css"

export function Card({ className, ...props }: ComponentProps<"div">) {
  return <div {...props} className={[styles.card, className].filter(Boolean).join(" ")} />
}

export function Badge({
  children,
  large,
  color = "accent",
}: {
  children: ReactNode
  large?: boolean
  color?: "accent" | "blue"
}) {
  return (
    <span className={styles.badge} data-large={large ? true : undefined} data-accent-color={color}>
      {children}
    </span>
  )
}

export function Separator({ decorative, className }: { decorative?: boolean; className?: string }) {
  return (
    <Primitive
      aria-hidden={decorative}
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
  const render = isValidElement(children) ? children : undefined
  const placeholder = useRender({
    defaultTagName: "span",
    render,
    props: {
      ...props,
      children: render ? undefined : children,
      "aria-hidden": true,
      inert: true,
      tabIndex: -1,
      className: [styles.skeleton, className].filter(Boolean).join(" "),
      style: { width, height, ...style },
    },
  })
  return loading ? placeholder : children
}

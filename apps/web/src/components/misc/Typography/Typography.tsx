import { useRender } from "@base-ui/react/use-render"
import { isValidElement, type ComponentPropsWithRef, type CSSProperties } from "react"

import { splitLayoutProps, type LayoutProps } from "../../layout/Layout"

import styles from "./Typography.module.css"

type TextProps = Omit<ComponentPropsWithRef<"span">, "color"> &
  Pick<LayoutProps, "mb" | "ml" | "mr" | "mt"> & {
    as?: "span" | "p" | "label" | "div" | "h1" | "h2" | "h3"
    asChild?: boolean
    size?: string | { initial?: string; sm?: string; md?: string }
    color?: string
    weight?: string
    align?: CSSProperties["textAlign"]
    wrap?: CSSProperties["textWrap"]
    htmlFor?: string
    trim?: string
    highContrast?: boolean
    heading?: boolean
  }

function Typography({
  as = "span",
  asChild,
  children,
  size,
  color,
  weight,
  align,
  wrap,
  trim,
  highContrast,
  heading = false,
  className,
  style,
  ref,
  ...props
}: TextProps) {
  const { domProps, variables, responsiveClasses } = splitLayoutProps(props)
  const render = asChild && isValidElement(children) ? children : undefined
  const initial = typeof size === "object" ? size.initial : size
  const font = (value: string) => `var(--font-size-${value})`
  const line = (value: string) => `var(--${heading ? "heading-" : ""}line-height-${value})`
  const spacing = (value: string) => `var(--letter-spacing-${value})`
  return useRender({
    defaultTagName: as,
    render,
    ref,
    props: {
      ...domProps,
      children: render ? undefined : children,
      className: [styles.text, ...responsiveClasses, className].filter(Boolean).join(" "),
      "data-trim": trim,
      "data-accent-color": color,
      style: {
        ...variables,
        "--text-size": initial ? font(initial) : undefined,
        "--text-line": initial ? line(initial) : undefined,
        "--text-spacing": initial ? spacing(initial) : undefined,
        "--text-size-sm": typeof size === "object" && size.sm ? font(size.sm) : undefined,
        "--text-line-sm": typeof size === "object" && size.sm ? line(size.sm) : undefined,
        "--text-size-md": typeof size === "object" && size.md ? font(size.md) : undefined,
        "--text-line-md": typeof size === "object" && size.md ? line(size.md) : undefined,
        "--text-spacing-sm": typeof size === "object" && size.sm ? spacing(size.sm) : undefined,
        "--text-spacing-md": typeof size === "object" && size.md ? spacing(size.md) : undefined,
        color: color
          ? `var(--${color}-${highContrast ? "12" : "a11"}, var(--${color}-11, currentColor))`
          : undefined,
        fontWeight: weight
          ? `var(--font-weight-${weight})`
          : heading
            ? "var(--font-weight-bold)"
            : undefined,
        textAlign: align,
        textWrap: wrap,
        ...style,
      },
    },
  })
}

export function Text(props: TextProps) {
  return <Typography {...props} />
}
export function Heading(props: TextProps) {
  return <Typography as="h1" size="6" heading {...props} />
}

export function Link({
  asChild,
  children,
  size = "3",
  wrap,
  className,
  ...props
}: ComponentPropsWithRef<"a"> & {
  asChild?: boolean
  size?: string
  wrap?: CSSProperties["textWrap"]
}) {
  const render = asChild && isValidElement(children) ? children : undefined
  return useRender({
    defaultTagName: "a",
    render,
    props: {
      ...props,
      children: render ? undefined : children,
      className: [styles.link, className].filter(Boolean).join(" "),
      style: {
        fontSize: `var(--font-size-${size})`,
        lineHeight: `var(--line-height-${size})`,
        letterSpacing: `var(--letter-spacing-${size})`,
        textWrap: wrap,
        ...props.style,
      },
    },
  })
}

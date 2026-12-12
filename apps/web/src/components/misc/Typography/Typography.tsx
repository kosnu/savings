import { createElement, type ComponentProps, type CSSProperties } from "react"

import styles from "./Typography.module.css"

type TextSize = "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8"

type TextProps = Omit<ComponentProps<"span">, "color"> & {
  as?: "span" | "p" | "label" | "div" | "dt" | "dd" | "legend" | "figcaption" | "output"
  size?: TextSize
  color?: "gray" | "green" | "yellow" | "red"
  weight?: "regular" | "medium" | "bold"
  align?: CSSProperties["textAlign"]
  htmlFor?: string
}

type HeadingProps = Omit<TextProps, "as" | "htmlFor" | "ref"> & {
  as?: "h1" | "h2" | "h3"
  ref?: React.Ref<HTMLHeadingElement>
}

function typography(
  { size, color, weight, align, style }: TextProps,
  heading = false,
): CSSProperties & Record<`--${string}`, string | undefined> {
  return {
    "--text-size": size && `var(--font-size-${size})`,
    "--text-line": size && `var(--${heading ? "heading-" : ""}line-height-${size})`,
    "--text-spacing": size && `var(--letter-spacing-${size})`,
    fontWeight: weight && `var(--font-weight-${weight})`,
    color: color && `var(--${color}-a11)`,
    textAlign: align,
    ...style,
  }
}

export function Text({ as = "span", size, color, weight, align, style, ...props }: TextProps) {
  return createElement(as, {
    ...props,
    className: [styles.text, props.className].filter(Boolean).join(" "),
    "data-accent-color": color,
    style: typography({ size, color, weight, align, style }),
  })
}

export function Heading({
  as = "h1",
  size = "6",
  weight = "bold",
  color,
  align,
  style,
  ...props
}: HeadingProps) {
  return createElement(as, {
    ...props,
    className: [styles.text, props.className].filter(Boolean).join(" "),
    style: typography({ size, color, weight, align, style }, true),
  })
}

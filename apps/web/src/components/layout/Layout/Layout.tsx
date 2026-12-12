import { createElement, type ComponentProps, type CSSProperties } from "react"

import styles from "./Layout.module.css"

type Space = "0" | "1" | "2" | "3" | "4" | "5"

interface FlexProps extends Omit<ComponentProps<"div">, "ref"> {
  ref?: React.Ref<HTMLElement>
  as?: "div" | "span" | "section" | "nav" | "header" | "footer" | "figcaption" | "ul" | "output"
  direction?: "column" | "row"
  align?: CSSProperties["alignItems"]
  justify?: "start" | "center" | "end" | "between"
  wrap?: "wrap"
  gap?: Space
  mt?: Space
  pt?: Space
  width?: CSSProperties["width"]
  minWidth?: CSSProperties["minWidth"]
  flexGrow?: CSSProperties["flexGrow"]
  flexShrink?: CSSProperties["flexShrink"]
}

export function Flex({
  as = "div",
  direction,
  align,
  justify,
  wrap,
  gap,
  mt,
  pt,
  width,
  minWidth,
  flexGrow,
  flexShrink,
  className,
  style,
  ...props
}: FlexProps) {
  return createElement(as, {
    ...props,
    className: [styles.flex, className].filter(Boolean).join(" "),
    style: {
      flexDirection: direction,
      alignItems: align,
      justifyContent: justify === "between" ? "space-between" : justify,
      flexWrap: wrap,
      gap: gap && `var(--space-${gap})`,
      marginTop: mt && `var(--space-${mt})`,
      paddingTop: pt && `var(--space-${pt})`,
      width,
      minWidth,
      flexGrow,
      flexShrink,
      ...style,
    },
  })
}

interface ContainerProps extends Omit<ComponentProps<"section">, "ref"> {
  as?: "div" | "section"
  ref?: React.Ref<HTMLElement>
  size?: "1" | "2" | "4"
  padded?: boolean
}

export function Container({
  as = "div",
  size = "2",
  padded,
  className,
  style,
  ...props
}: ContainerProps) {
  return createElement(as, {
    ...props,
    className: [styles.container, padded && styles.padded, className].filter(Boolean).join(" "),
    style: { "--content-width": `var(--container-${size})`, ...style },
  })
}

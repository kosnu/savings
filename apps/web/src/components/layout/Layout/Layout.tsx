import { useRender } from "@base-ui/react/use-render"
import { cloneElement, isValidElement, type ComponentPropsWithRef, type ReactNode } from "react"

import styles from "./Layout.module.css"

const breakpoints = ["initial", "sm", "md"] as const
type Breakpoint = (typeof breakpoints)[number]
export type Responsive<T> = T | Partial<Record<Breakpoint, T>>

const layoutProperties = {
  align: ["align-items"],
  alignContent: ["align-content"],
  columns: ["grid-template-columns"],
  direction: ["flex-direction"],
  display: ["display"],
  flexGrow: ["flex-grow"],
  flexShrink: ["flex-shrink"],
  gap: ["gap"],
  justify: ["justify-content"],
  minHeight: ["min-height"],
  minWidth: ["min-width"],
  maxWidth: ["max-width"],
  width: ["width"],
  wrap: ["flex-wrap"],
  m: ["margin"],
  mb: ["margin-bottom"],
  ml: ["margin-left"],
  mr: ["margin-right"],
  mt: ["margin-top"],
  p: ["padding"],
  pb: ["padding-bottom"],
  pt: ["padding-top"],
  px: ["padding-inline"],
  py: ["padding-block"],
} as const

type LayoutKey = keyof typeof layoutProperties
function isLayoutKey(key: string): key is LayoutKey {
  return Object.hasOwnProperty.call(layoutProperties, key)
}
type LayoutValue = string | number
type ResponsiveLayoutKey =
  | "align"
  | "columns"
  | "direction"
  | "display"
  | "gap"
  | "minHeight"
  | "mt"
  | "p"
  | "px"
  | "py"
type LayoutStyleProps = Partial<Record<Exclude<LayoutKey, ResponsiveLayoutKey>, LayoutValue>> &
  Partial<Record<ResponsiveLayoutKey, Responsive<LayoutValue>>>
export type LayoutProps = Omit<ComponentPropsWithRef<"div">, "color"> &
  LayoutStyleProps & { as?: "div" | "span"; asChild?: boolean }

function styleValue(key: LayoutKey, value: LayoutValue) {
  const raw = String(value)
  if (/^(m|p|gap)/.test(key) && /^-?[0-9]$/.test(raw)) {
    // min/max は余白ではない。
    if (key !== "minHeight" && key !== "minWidth" && key !== "maxWidth") {
      return raw.startsWith("-") ? `calc(-1 * var(--space-${raw.slice(1)}))` : `var(--space-${raw})`
    }
  }
  if (key === "columns" && /^\d+$/.test(raw)) return `repeat(${raw}, minmax(0, 1fr))`
  if (key === "justify" && ["between", "around", "evenly"].includes(raw)) return `space-${raw}`
  return /^\d+$/.test(raw) && key !== "flexGrow" && key !== "flexShrink" ? `${raw}px` : raw
}

export function splitLayoutProps<T extends LayoutStyleProps>(props: T) {
  const domProps = { ...props }
  const variables: Record<string, string> = {}
  const responsiveClasses: string[] = []
  for (const key in layoutProperties) {
    if (!isLayoutKey(key)) continue
    const input = props[key]
    delete domProps[key]
    if (input === undefined) continue
    const [property] = layoutProperties[key]
    const values = typeof input === "object" ? input : { initial: input }
    responsiveClasses.push(styles[property])
    for (const bp of breakpoints) {
      const value = values[bp]
      variables[`--layout-${property}-${bp}`] =
        value === undefined ? "initial" : styleValue(key, value)
    }
  }
  return { domProps, variables, responsiveClasses }
}

function Layout({ as = "div", asChild, children, className, style, ref, ...props }: LayoutProps) {
  const { domProps, variables, responsiveClasses } = splitLayoutProps(props)
  const render = asChild && isValidElement(children) ? children : undefined
  return useRender({
    defaultTagName: as,
    render,
    ref,
    props: {
      ...domProps,
      children: render ? undefined : children,
      className: [...responsiveClasses, className].filter(Boolean).join(" "),
      style: { ...variables, ...style },
    },
  })
}

export function Box(props: LayoutProps) {
  return <Layout {...props} />
}
export function Flex(props: LayoutProps) {
  return <Layout display="flex" {...props} />
}
export function Grid(props: LayoutProps) {
  return <Layout display="grid" {...props} />
}
export function Container({
  size = "3",
  asChild,
  children,
  ...props
}: LayoutProps & { size?: string }) {
  const child = asChild && isValidElement<{ children?: ReactNode }>(children) ? children : null
  const inner = (
    <div style={{ width: "100%", maxWidth: `var(--container-${size})` }}>
      {child ? child.props.children : children}
    </div>
  )
  return (
    <Layout
      display="flex"
      direction="column"
      align="center"
      flexGrow="1"
      flexShrink="0"
      {...props}
      asChild={Boolean(child)}
    >
      {child ? cloneElement(child, undefined, inner) : inner}
    </Layout>
  )
}

export function Section({
  size = "3",
  children,
  ...props
}: LayoutProps & { size?: string; children?: ReactNode }) {
  return (
    <Layout asChild {...props}>
      <section style={{ paddingBlock: `var(--section-${size})` }}>{children}</section>
    </Layout>
  )
}

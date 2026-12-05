import { Select as Primitive } from "@base-ui/react/select"
import { Check as CheckIcon, ChevronDown as ChevronDownIcon } from "lucide-react"
import {
  createContext,
  useContext,
  type ComponentProps,
  type CSSProperties,
  type ReactNode,
} from "react"

import type { Responsive } from "../../layout/Layout"

import styles from "./Select.module.css"

type Size = Responsive<"1" | "2" | "3">
const SizeContext = createContext<Size>("2")

export type SelectOpenChange = NonNullable<Primitive.Root.Props<string>["onOpenChange"]>

type RootProps = Omit<Primitive.Root.Props<string>, "onValueChange" | "modal"> & {
  size?: Size
  onValueChange?: (value: string) => void
}

function Root({ size = "2", onValueChange, ...props }: RootProps) {
  return (
    <SizeContext.Provider value={size}>
      <Primitive.Root<string>
        {...props}
        modal={false}
        onValueChange={(value) => onValueChange?.(value ?? "")}
      />
    </SizeContext.Provider>
  )
}

function Trigger({
  placeholder,
  className,
  style,
  ...props
}: Omit<ComponentProps<typeof Primitive.Trigger>, "className" | "style"> & {
  placeholder?: string
  className?: string
  style?: CSSProperties
}) {
  const size = useContext(SizeContext)
  const initial = typeof size === "string" ? size : (size.initial ?? "2")
  const sm = typeof size === "object" ? size.sm : undefined
  const css: CSSProperties & { [key: `--${string}`]: string | undefined } = {
    "--select-height": `var(--control-${initial})`,
    "--select-font": `var(--control-font-${initial})`,
    "--select-height-sm": sm ? `var(--control-${sm})` : undefined,
    "--select-font-sm": sm ? `var(--control-font-${sm})` : undefined,
    ...style,
  }
  return (
    <Primitive.Trigger
      {...props}
      className={[styles.trigger, className].filter(Boolean).join(" ")}
      style={css}
    >
      <Primitive.Value className={styles.value} placeholder={placeholder} />
      <Primitive.Icon className={styles.icon}>
        <ChevronDownIcon size={15} />
      </Primitive.Icon>
    </Primitive.Trigger>
  )
}

function Content({ children }: { children?: ReactNode }) {
  return (
    <Primitive.Positioner
      alignItemWithTrigger={false}
      positionMethod="fixed"
      sideOffset={4}
      className={styles.positioner}
    >
      <Primitive.Popup className={styles.popup}>{children}</Primitive.Popup>
    </Primitive.Positioner>
  )
}

function Item({
  children,
  className,
  ...props
}: Omit<ComponentProps<typeof Primitive.Item>, "className"> & { className?: string }) {
  return (
    <Primitive.Item {...props} className={[styles.item, className].filter(Boolean).join(" ")}>
      <Primitive.ItemIndicator className={styles.indicator}>
        <CheckIcon size={15} />
      </Primitive.ItemIndicator>
      <Primitive.ItemText>{children}</Primitive.ItemText>
    </Primitive.Item>
  )
}

export const Select = { Root, Trigger, Content, Item }

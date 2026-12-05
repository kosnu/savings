import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox"
import { Input } from "@base-ui/react/input"
import { Progress as ProgressPrimitive } from "@base-ui/react/progress"
import { Check as CheckIcon } from "lucide-react"
import type { ComponentProps, CSSProperties } from "react"

import type { Responsive } from "../../layout/Layout"

import styles from "./FormControls.module.css"

type InputSize = Responsive<"1" | "2" | "3">

function TextInput({
  size = "2",
  className,
  children,
  style,
  ...props
}: Omit<ComponentProps<"input">, "size"> & { size?: InputSize }) {
  const initial = typeof size === "string" ? size : (size.initial ?? "2")
  const sm = typeof size === "object" ? size.sm : undefined
  const css: CSSProperties & { [key: `--${string}`]: string | undefined } = {
    "--input-height": `var(--control-${initial})`,
    "--input-font": `var(--control-font-${initial})`,
    "--input-height-sm": sm ? `var(--control-${sm})` : undefined,
    "--input-font-sm": sm ? `var(--control-font-${sm})` : undefined,
    ...style,
  }
  return (
    <div
      data-text-input=""
      className={[styles.inputBox, className].filter(Boolean).join(" ")}
      style={css}
    >
      {children}
      <Input className={styles.input} {...props} />
    </div>
  )
}

function InputSlot(props: ComponentProps<"span">) {
  return <span {...props} className={styles.slot} />
}

export const TextField = { Root: TextInput, Slot: InputSlot }

export function Checkbox({
  className,
  ...props
}: ComponentProps<typeof CheckboxPrimitive.Root> & { className?: string }) {
  return (
    <CheckboxPrimitive.Root
      {...props}
      className={[styles.checkbox, className].filter(Boolean).join(" ")}
    >
      <CheckboxPrimitive.Indicator className={styles.check}>
        <CheckIcon size={15} />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  )
}

export function Progress({
  className,
  color = "accent",
  radius,
  size = "2",
  ...props
}: ComponentProps<typeof ProgressPrimitive.Root> & {
  className?: string
  color?: string
  radius?: string
  size?: string
}) {
  const css: CSSProperties & { [key: `--${string}`]: string | undefined } = {
    "--progress-color": `var(--${color}-9, var(--accent-9))`,
    "--progress-height": size === "1" ? "4px" : "8px",
    borderRadius: radius === "full" ? "9999px" : undefined,
  }
  return (
    <ProgressPrimitive.Root
      data-accent-color={color}
      {...props}
      className={[styles.progress, className].filter(Boolean).join(" ")}
      style={css}
    >
      <ProgressPrimitive.Track className={styles.track}>
        <ProgressPrimitive.Indicator className={styles.progressIndicator} />
      </ProgressPrimitive.Track>
    </ProgressPrimitive.Root>
  )
}

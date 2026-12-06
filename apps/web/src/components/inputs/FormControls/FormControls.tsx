import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox"
import { Progress as ProgressPrimitive } from "@base-ui/react/progress"
import { CheckIcon } from "@radix-ui/react-icons"
import type { ComponentProps, CSSProperties } from "react"

import styles from "./FormControls.module.css"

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
        <CheckIcon />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  )
}

export function Progress({
  className,
  color = "accent",
  radius,
  size = "2",
  min = 0,
  max = 100,
  value,
  ...props
}: ComponentProps<typeof ProgressPrimitive.Root> & {
  className?: string
  color?: string
  radius?: string
  size?: string
}) {
  const fraction =
    value === null || max <= min ? 0 : Math.max(0, Math.min(1, (value - min) / (max - min)))
  const css: CSSProperties & { [key: `--${string}`]: string | undefined } = {
    "--progress-color": `var(--${color}-track, var(--${color}-9, var(--accent-9)))`,
    "--progress-fraction": String(fraction),
    "--progress-height": size === "1" ? "4px" : size === "2" ? "6px" : "8px",
    borderRadius: radius === "full" ? "9999px" : undefined,
  }
  return (
    <ProgressPrimitive.Root
      data-accent-color={color}
      {...props}
      min={min}
      max={max}
      value={value}
      className={[styles.progress, className].filter(Boolean).join(" ")}
      style={css}
    >
      <ProgressPrimitive.Track className={styles.track}>
        <ProgressPrimitive.Indicator
          className={styles.progressIndicator}
          data-progress-fill=""
          style={{ width: "100%" }}
        />
      </ProgressPrimitive.Track>
    </ProgressPrimitive.Root>
  )
}

import { Combobox } from "@base-ui/react/combobox"
import { Select } from "@base-ui/react/select"
import { ChevronDownIcon } from "@radix-ui/react-icons"
import type { ComponentProps, ReactNode } from "react"

import type { ControlSize } from "../../controlSize"

import sizes from "../../controlSize.module.css"
import styles from "./SelectionTrigger.module.css"

type Props = Pick<ComponentProps<"button">, "ref" | "id" | "autoFocus" | "aria-label"> & {
  size?: ControlSize
} & (
    | {
        kind: "select"
        fullWidth?: boolean
        muted?: boolean
        children: ReactNode
      }
    | {
        kind: "combobox"
        "aria-label": string
        onMouseDown?: Combobox.Trigger.Props["onMouseDown"]
      }
  )

export function SelectionTrigger({
  size = "2",
  ref,
  id,
  autoFocus,
  "aria-label": ariaLabel,
  ...props
}: Props) {
  const isSelect = props.kind === "select"
  const { Trigger, Icon } = isSelect ? Select : Combobox
  const className = isSelect
    ? `${sizes.control} ${sizes.field} ${styles.select}`
    : `${sizes.control} ${styles.combobox}`

  return (
    <Trigger
      type="button"
      id={id}
      ref={ref}
      autoFocus={autoFocus}
      aria-label={ariaLabel}
      data-size={size}
      data-full-width={isSelect && props.fullWidth ? true : undefined}
      data-muted={isSelect && props.muted ? true : undefined}
      onMouseDown={isSelect ? undefined : props.onMouseDown}
      className={className}
    >
      {isSelect && props.children}
      <Icon className={styles.icon}>
        <ChevronDownIcon />
      </Icon>
    </Trigger>
  )
}

import { Select as Primitive } from "@base-ui/react/select"
import { CheckIcon, ChevronDownIcon } from "@radix-ui/react-icons"
import type { ReactNode, Ref } from "react"

import type { ControlSize } from "../../controlSize"

import sizes from "../../controlSize.module.css"
import selection from "../selectionTrigger.module.css"
import styles from "./Select.module.css"

type SelectProps = Pick<
  Primitive.Root.Props<string>,
  "defaultOpen" | "disabled" | "name" | "onOpenChange" | "onValueChange" | "open"
> & {
  value: string | null
  items: readonly { value: string; label: ReactNode; muted?: boolean }[]
  // 非同期の選択肢は利用側の Suspense 境界で描画し、選択済みの表示を別に渡す。
  valueLabel?: ReactNode
  children?: ReactNode
  id?: string
  "aria-label"?: string
  ref?: Ref<HTMLButtonElement>
  autoFocus?: boolean
  placeholder?: string
  alignItemWithTrigger?: boolean
  size?: ControlSize
  fullWidth?: boolean
}

export function Select({
  items,
  children,
  id,
  "aria-label": ariaLabel,
  ref,
  autoFocus,
  placeholder,
  alignItemWithTrigger,
  size = "2",
  fullWidth,
  valueLabel,
  ...rootProps
}: SelectProps) {
  const mutedValue = items.find((item) => item.value === rootProps.value)?.muted

  return (
    <Primitive.Root<string> {...rootProps} items={items} modal={false}>
      <Primitive.Trigger
        type="button"
        data-size={size}
        id={id}
        aria-label={ariaLabel}
        ref={ref}
        autoFocus={autoFocus}
        data-full-width={fullWidth ? true : undefined}
        data-muted={mutedValue ? true : undefined}
        className={`${sizes.control} ${sizes.field} ${selection.trigger} ${styles.trigger}`}
      >
        <Primitive.Value className={styles.value} placeholder={placeholder}>
          {valueLabel}
        </Primitive.Value>
        <Primitive.Icon className={selection.icon}>
          <ChevronDownIcon />
        </Primitive.Icon>
      </Primitive.Trigger>
      <Primitive.Positioner
        alignItemWithTrigger={alignItemWithTrigger}
        positionMethod="fixed"
        sideOffset={4}
        className={styles.positioner}
      >
        <Primitive.Popup data-size={size} className={`${sizes.control} ${styles.popup}`}>
          {items.map(({ value, label, muted }) => (
            <SelectOption key={value} value={value} muted={muted}>
              {label}
            </SelectOption>
          ))}
          {children}
        </Primitive.Popup>
      </Primitive.Positioner>
    </Primitive.Root>
  )
}

interface SelectOptionProps {
  value: string
  children: ReactNode
  disabled?: boolean
  muted?: boolean
}

export function SelectOption({ children, muted, ...props }: SelectOptionProps) {
  return (
    <Primitive.Item {...props} className={styles.item} data-muted={muted ? true : undefined}>
      <Primitive.ItemIndicator className={styles.indicator}>
        <CheckIcon />
      </Primitive.ItemIndicator>
      <Primitive.ItemText>{children}</Primitive.ItemText>
    </Primitive.Item>
  )
}

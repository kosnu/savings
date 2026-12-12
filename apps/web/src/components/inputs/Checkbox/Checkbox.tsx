import { Checkbox as Primitive } from "@base-ui/react/checkbox"
import { CheckIcon } from "@radix-ui/react-icons"

import { Text } from "../../misc/Typography"

import styles from "./Checkbox.module.css"

type CheckboxProps = Pick<
  Primitive.Root.Props,
  "checked" | "defaultChecked" | "disabled" | "name" | "onCheckedChange"
> & { label: string }

export function Checkbox({ label, ...props }: CheckboxProps) {
  return (
    <Text as="label" size="2" className={styles.label}>
      <Primitive.Root {...props} className={styles.checkbox}>
        <Primitive.Indicator className={styles.check}>
          <CheckIcon />
        </Primitive.Indicator>
      </Primitive.Root>
      {label}
    </Text>
  )
}

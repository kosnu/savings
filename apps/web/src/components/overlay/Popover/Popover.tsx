import { Popover as Primitive } from "@base-ui/react/popover"
import type { ComponentProps } from "react"

import styles from "./Popover.module.css"

function Content({
  className,
  ...props
}: ComponentProps<typeof Primitive.Popup> & { className?: string }) {
  return (
    <Primitive.Portal>
      <Primitive.Positioner positionMethod="fixed" sideOffset={4} className={styles.positioner}>
        <Primitive.Popup
          {...props}
          className={[styles.popup, className].filter(Boolean).join(" ")}
        />
      </Primitive.Positioner>
    </Primitive.Portal>
  )
}

export const Popover = {
  Root: Primitive.Root,
  Trigger: Primitive.Trigger,
  Close: Primitive.Close,
  Content,
}

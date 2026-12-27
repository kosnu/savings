import { Popover } from "@base-ui/react/popover"
import type { ReactNode } from "react"

import styles from "./PopoverPanel.module.css"

interface PopoverPanelProps {
  "aria-label": string
  initialFocus?: Popover.Popup.Props["initialFocus"]
  children: ReactNode
}

export function PopoverPanel(props: PopoverPanelProps) {
  return (
    <Popover.Portal>
      <Popover.Positioner positionMethod="fixed" sideOffset={4} className={styles.positioner}>
        <Popover.Popup {...props} className={styles.popup} />
      </Popover.Positioner>
    </Popover.Portal>
  )
}

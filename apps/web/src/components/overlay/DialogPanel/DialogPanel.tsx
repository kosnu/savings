import { Dialog } from "@base-ui/react/dialog"
import type { ReactNode } from "react"

import styles from "./DialogPanel.module.css"

interface DialogPanelProps {
  title: string
  description?: ReactNode
  children: ReactNode
  initialFocus?: Dialog.Popup.Props["initialFocus"]
  responsive?: boolean
  closeButton?: ReactNode
}

export function DialogPanel({
  title,
  description,
  children,
  initialFocus,
  responsive,
  closeButton,
}: DialogPanelProps) {
  return (
    <Dialog.Portal>
      <Dialog.Backdrop className={styles.backdrop} />
      <Dialog.Popup
        className={responsive ? styles.responsive : styles.popup}
        initialFocus={initialFocus}
      >
        {closeButton}
        <Dialog.Title className={styles.title}>{title}</Dialog.Title>
        {description && (
          <Dialog.Description className={styles.description}>{description}</Dialog.Description>
        )}
        {children}
      </Dialog.Popup>
    </Dialog.Portal>
  )
}

import { Dialog } from "@base-ui/react/dialog"
import { Cross1Icon } from "@radix-ui/react-icons"
import type { ReactElement, ReactNode } from "react"
import { useTranslation } from "react-i18next"

import { IconButton } from "../../buttons/ActionButton"
import { DialogPanel } from "../DialogPanel"

import styles from "./ResponsiveOverlay.module.css"

interface ResponsiveOverlayProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  trigger?: ReactElement
  title: string
  description?: ReactNode
  children: ReactNode
  dismissible?: boolean
  canCloseOnEscape?: () => boolean
}

export function ResponsiveOverlay({
  open,
  onOpenChange,
  trigger,
  title,
  description,
  children,
  dismissible = true,
  canCloseOnEscape,
}: ResponsiveOverlayProps) {
  const { t } = useTranslation()

  return (
    <Dialog.Root
      open={open}
      disablePointerDismissal={!dismissible}
      onOpenChange={(nextOpen, details) => {
        if (
          details.reason === "escape-key" &&
          (details.event.defaultPrevented || !(canCloseOnEscape?.() ?? dismissible))
        ) {
          details.cancel()
          return
        }
        onOpenChange(nextOpen)
      }}
    >
      {trigger && <Dialog.Trigger render={trigger} />}
      <DialogPanel
        responsive
        title={title}
        description={description}
        closeButton={
          dismissible && (
            <Dialog.Close
              render={
                <IconButton
                  aria-label={t("common.close", { target: title })}
                  className={styles.closeButton}
                  variant="ghost"
                  color="gray"
                >
                  <Cross1Icon />
                </IconButton>
              }
            />
          )
        }
      >
        {children}
      </DialogPanel>
    </Dialog.Root>
  )
}

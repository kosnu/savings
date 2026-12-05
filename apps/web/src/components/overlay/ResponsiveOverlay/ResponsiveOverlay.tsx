import { X as Cross1Icon } from "lucide-react"
import type { CSSProperties, ReactElement, ReactNode } from "react"
import { useTranslation } from "react-i18next"

import { useMediaQuery } from "../../../utils/useMediaQuery"
import { IconButton } from "../../buttons/ActionButton"
import { MOBILE_OVERLAY_MEDIA_QUERY } from "../constants"
import { Dialog } from "../Dialog"

import styles from "./ResponsiveOverlay.module.css"

interface ResponsiveOverlayProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  // Dialog.Trigger には props / ref を受け取れる単一要素を渡す。
  // Fragment や複数要素、props を透過しない要素は想定しない。
  trigger?: ReactElement
  title: string
  description?: ReactNode
  children: ReactNode
  dismissible?: boolean
  onEscapeKeyDown?: (event: KeyboardEvent) => void
}

export function ResponsiveOverlay({
  open,
  onOpenChange,
  trigger,
  title,
  description,
  children,
  dismissible = true,
  onEscapeKeyDown,
}: ResponsiveOverlayProps) {
  const { t } = useTranslation()
  const isMobile = useMediaQuery(MOBILE_OVERLAY_MEDIA_QUERY)
  const contentClassName = [styles.content, isMobile ? styles.sheetContent : styles.dialogContent]
    .filter(Boolean)
    .join(" ")
  const mobileContentStyle: CSSProperties | undefined = isMobile
    ? {
        position: "fixed",
        inset: 0,
        transform: "none",
        width: "100vw",
        maxWidth: "none",
        height: "100dvh",
        margin: 0,
        maxHeight: "none",
        borderRadius: 0,
      }
    : undefined

  return (
    <Dialog.Root
      open={open}
      disablePointerDismissal={!dismissible}
      onOpenChange={(nextOpen, details) => {
        if (!nextOpen && details.reason === "escape-key") {
          onEscapeKeyDown?.(details.event)
          if (!dismissible || details.event.defaultPrevented) {
            details.cancel()
            return
          }
        }
        onOpenChange(nextOpen)
      }}
    >
      {trigger ? <Dialog.Trigger render={trigger} /> : null}
      <Dialog.Content
        className={contentClassName}
        data-overlay-variant={isMobile ? "sheet" : "dialog"}
        style={mobileContentStyle}
      >
        {dismissible ? (
          <div className={styles.mobileHeader}>
            <Dialog.Close
              render={
                <IconButton
                  aria-label={t("common.close", { target: title })}
                  className={styles.closeButton}
                  size="2"
                  variant="ghost"
                >
                  <Cross1Icon size={15} />
                </IconButton>
              }
            />
          </div>
        ) : null}
        {/* 必要になれば Escape と outside click は別 prop に分けて制御できる。 */}
        <Dialog.Title className={isMobile ? styles.mobileTitle : undefined}>{title}</Dialog.Title>
        {description ? (
          <Dialog.Description className={styles.description} size="2">
            {description}
          </Dialog.Description>
        ) : null}
        {children}
      </Dialog.Content>
    </Dialog.Root>
  )
}

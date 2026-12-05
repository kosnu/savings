import { Toast } from "@base-ui/react/toast"
import { X } from "lucide-react"
import { type ReactNode, useEffect, useId } from "react"
import { useTranslation } from "react-i18next"

import { IconButton } from "../../buttons/ActionButton"

import styles from "./Snackbar.module.css"

type SnackbarType = "info" | "success" | "warning" | "error"

const accentColor = { info: "gray", success: "green", warning: "yellow", error: "red" } as const

type SnackbarProps = {
  message: ReactNode
  type?: SnackbarType
  duration?: number
  open: boolean
  onClose: () => void
}

export function Snackbar(props: SnackbarProps) {
  return (
    <Toast.Provider limit={1}>
      <SnackbarToast {...props} />
    </Toast.Provider>
  )
}

function SnackbarToast({ message, type = "info", open, duration = 3000, onClose }: SnackbarProps) {
  const id = useId()
  const { add, close, toasts } = Toast.useToastManager()
  const { t } = useTranslation()
  useEffect(() => {
    if (open) add({ id, description: message, type, timeout: duration, onClose })
    else close(id)
  }, [add, close, duration, id, message, onClose, open, type])

  return (
    <Toast.Portal>
      <Toast.Viewport className={styles.toastViewport}>
        {toasts.map((toast) => (
          <Toast.Root
            key={toast.id}
            toast={toast}
            className={styles.toastRoot}
            data-accent-color={accentColor[type]}
            swipeDirection="right"
          >
            <Toast.Content className={styles.toastContent}>
              <Toast.Description className={styles.toastDescription} />
              <Toast.Close
                render={
                  <IconButton
                    aria-label={t("common.close", { target: "snackbar" })}
                    className={styles.toastAction}
                    size="2"
                    radius="full"
                    variant="soft"
                  >
                    <X size={15} />
                  </IconButton>
                }
              />
            </Toast.Content>
          </Toast.Root>
        ))}
      </Toast.Viewport>
    </Toast.Portal>
  )
}

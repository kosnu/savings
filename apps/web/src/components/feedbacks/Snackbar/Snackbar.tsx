import { Toast } from "@base-ui/react/toast"
import { Cross1Icon as X } from "@radix-ui/react-icons"
import { useTranslation } from "react-i18next"

import { IconButton } from "../../buttons/ActionButton"

import styles from "./Snackbar.module.css"

export function Snackbar() {
  const { toasts } = Toast.useToastManager()
  const { t } = useTranslation()
  if (toasts.length === 0) return null

  return (
    <Toast.Portal>
      <Toast.Viewport className={styles.toastViewport}>
        {toasts.map((toast) => (
          <Toast.Root
            key={toast.id}
            toast={toast}
            className={styles.toastRoot}
            data-accent-color={toast.type}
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
                    variant="soft"
                  >
                    <X />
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

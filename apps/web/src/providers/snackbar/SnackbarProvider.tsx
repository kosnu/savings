import { Toast } from "@base-ui/react/toast"
import { type ReactNode, useCallback } from "react"

import { Snackbar } from "../../components/feedbacks/Snackbar"

const accentColor = { info: "gray", success: "green", warning: "yellow", error: "red" }

export function SnackbarProvider({ children }: { children: ReactNode }) {
  return (
    <Toast.Provider limit={1}>
      {children}
      <Snackbar />
    </Toast.Provider>
  )
}

export function useSnackbar() {
  const { add } = Toast.useToastManager()
  const openSnackbar = useCallback(
    (type: keyof typeof accentColor, message: string, duration = 3000) => {
      add({ id: "snackbar", type: accentColor[type], description: message, timeout: duration })
    },
    [add],
  )
  return { openSnackbar }
}

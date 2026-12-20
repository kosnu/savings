import { Dialog } from "@base-ui/react/dialog"
import { Cross1Icon } from "@radix-ui/react-icons"
import { useQueryClient } from "@tanstack/react-query"
import { Link, useNavigate } from "@tanstack/react-router"
import { useCallback, useRef, type RefObject, useState, type ReactNode } from "react"
import { useTranslation } from "react-i18next"

import { Button, IconButton } from "../../components/buttons/ActionButton"
import { Callout } from "../../components/feedbacks/Callout"
import { Flex } from "../../components/layout/Layout"
import { Logo } from "../../components/misc/Logo"
import { Separator } from "../../components/misc/Surface"
import { Text } from "../../components/misc/Typography"
import { getSupabaseClient } from "../../lib/supabase"

import styles from "./Sidebar.module.css"

interface SidebarProps {
  children?: ReactNode
  id?: string
  menuButton?: RefObject<HTMLButtonElement | null>
  open: boolean
  permanent?: boolean
  onClose: () => void
}

export function Sidebar({
  children,
  id,
  menuButton,
  open,
  permanent = false,
  onClose,
}: SidebarProps) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const supabase = getSupabaseClient()
  const { t } = useTranslation()
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const [logoutFailed, setLogoutFailed] = useState(false)
  const closeButton = useRef<HTMLButtonElement>(null)
  const collapsed = permanent && !open

  const handleLogout = useCallback(async () => {
    if (isLoggingOut) return

    setIsLoggingOut(true)
    setLogoutFailed(false)

    try {
      const { error } = await supabase.auth.signOut({ scope: "local" })
      if (error) {
        console.error("Failed to sign out from supabase:", error)
        setLogoutFailed(true)
        return
      }

      queryClient.clear()
      await navigate({ to: "/" })
      onClose()
    } catch (error) {
      console.error("Failed to sign out from supabase:", error)
      setLogoutFailed(true)
    } finally {
      setIsLoggingOut(false)
    }
  }, [isLoggingOut, navigate, onClose, queryClient, supabase])

  const content = (
    <>
      <Flex
        className={styles.sidebarHeader}
        justify={collapsed ? "center" : "between"}
        align="center"
        gap="4"
      >
        <Link className={styles.brand} to="/" aria-label={t("app.name")} onClick={onClose}>
          <Logo width={24} height={24} alt="" />
          {!collapsed && (
            <Text size="3" weight="bold">
              {t("app.name")}
            </Text>
          )}
        </Link>
        {!permanent && (
          <Dialog.Close
            render={
              <IconButton
                ref={closeButton}
                aria-label={t("common.close", { target: "sidebar" })}
                variant="ghost"
              >
                <Cross1Icon />
              </IconButton>
            }
          />
        )}
      </Flex>
      {!permanent && <Separator />}
      <Flex
        as="nav"
        className={styles.sidebarContents}
        direction="column"
        gap="3"
        aria-label={t("navigation.main")}
      >
        {children}
      </Flex>
      {!permanent && <Separator />}
      <Flex className={styles.sidebarFooter} direction="column" gap="3">
        {logoutFailed ? (
          <Callout aria-live="polite" className={styles.logoutError}>
            {t("auth.logoutFailed")}
          </Callout>
        ) : null}
        <Button
          color="gray"
          loading={isLoggingOut}
          variant="soft"
          onClick={() => void handleLogout()}
        >
          {t("auth.logout")}
        </Button>
      </Flex>
    </>
  )

  if (permanent) {
    return (
      <aside id={id} data-open={open} data-permanent className={styles.sidebar}>
        {content}
      </aside>
    )
  }

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose()
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className={styles.backdrop} data-testid="sidebar-backdrop" />
        <Dialog.Popup
          id={id}
          aria-label={t("navigation.main")}
          initialFocus={closeButton}
          finalFocus={menuButton}
          className={styles.sidebar}
        >
          {content}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

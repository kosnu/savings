import { HamburgerMenuIcon } from "@radix-ui/react-icons"
import { Link } from "@tanstack/react-router"
import type { ReactNode, Ref } from "react"
import { useTranslation } from "react-i18next"

import { IconButton } from "../../components/buttons/ActionButton"
import { Logo } from "../../components/misc/Logo"

import styles from "./Header.module.css"

interface HeaderProps {
  onMenuClick?: () => void
  desktopMenu?: boolean
  menuButtonRef?: Ref<HTMLButtonElement>
  sidebarId?: string
  sidebarOpen?: boolean
  action?: ReactNode
}

const iconSize = { width: "22", height: "22" }

export function Header({
  onMenuClick,
  desktopMenu = false,
  menuButtonRef,
  sidebarId,
  sidebarOpen,
  action,
}: HeaderProps) {
  const { t } = useTranslation()

  if (!onMenuClick && !action) return null

  const menuLabel = desktopMenu
    ? t(sidebarOpen ? "header.closeSidebar" : "header.openSidebar")
    : t("header.menu")

  return (
    <header className={styles.header} data-desktop-menu={desktopMenu}>
      {onMenuClick && (
        <>
          <IconButton
            className={styles.menu}
            ref={menuButtonRef}
            aria-label={menuLabel}
            aria-expanded={sidebarOpen}
            aria-controls={desktopMenu || sidebarOpen ? sidebarId : undefined}
            size={desktopMenu ? "2" : "3"}
            color={desktopMenu ? "gray" : undefined}
            variant="ghost"
            onClick={onMenuClick}
          >
            {desktopMenu ? (
              <svg
                aria-hidden="true"
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <rect x="3" y="3" width="18" height="18" rx="2" />
                <path d="M9 3v18" />
              </svg>
            ) : (
              <HamburgerMenuIcon {...iconSize} />
            )}
          </IconButton>
          {!desktopMenu && (
            <Link
              to="/"
              aria-label={t("header.logo", { appName: t("app.name") })}
              className={styles.brand}
            >
              <Logo width={32} height={32} alt="" />
            </Link>
          )}
        </>
      )}

      {action}
    </header>
  )
}

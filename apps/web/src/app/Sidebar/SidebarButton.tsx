import { Link } from "@tanstack/react-router"
import type { ReactNode } from "react"

import { Button } from "../../components/buttons/ActionButton"

import styles from "./SidebarButton.module.css"

interface SidebarButtonProps {
  to: string
  label: ReactNode
  icon?: ReactNode
  iconOnly?: boolean
  ariaLabel: string
  onClick?: () => void
}

export function SidebarButton({
  to,
  label,
  icon,
  iconOnly = false,
  ariaLabel,
  onClick,
}: SidebarButtonProps) {
  return (
    <Button
      asChild
      aria-label={ariaLabel}
      className={styles.sidebarButton}
      variant="ghost"
      color="gray"
      size="3"
      onClick={onClick}
    >
      <Link
        to={to}
        activeOptions={{ exact: to === "/", includeSearch: false }}
        className={styles.sidebarButtonLink}
        title={iconOnly ? ariaLabel : undefined}
      >
        {icon && <span className={styles.icon}>{icon}</span>}
        {!iconOnly && label}
      </Link>
    </Button>
  )
}

import { Link } from "@tanstack/react-router"
import type { ReactNode } from "react"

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
    <Link
      to={to}
      activeOptions={{ exact: to === "/", includeSearch: false }}
      className={styles.sidebarButton}
      aria-label={ariaLabel}
      onClick={onClick}
      title={iconOnly ? ariaLabel : undefined}
    >
      {icon && <span className={styles.icon}>{icon}</span>}
      {!iconOnly && label}
    </Link>
  )
}

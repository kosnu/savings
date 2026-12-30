import { Link, Outlet } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"

import { Container, Flex } from "../../../components/layout/Layout"
import { Heading } from "../../../components/misc/Typography"

import styles from "./SettingsPage.module.css"

export function SettingsPage() {
  const { t } = useTranslation()

  return (
    <Container size="4">
      <Flex direction="column" gap="4">
        <Heading as="h1" size="6">
          <Link to="/settings" className={styles.headingLink}>
            {t("settings.title")}
          </Link>
        </Heading>
        <div className={styles.layout}>
          <Flex as="nav" direction="column" gap="2" aria-label={t("settings.sections")}>
            <Link to="/settings/account" className={styles.menuLink}>
              {t("navigation.account")}
            </Link>
            <Link to="/settings/connected-apps" className={styles.menuLink}>
              {t("connectedApps.heading")}
            </Link>
            <Link to="/settings/appearance" className={styles.menuLink}>
              {t("navigation.appearance")}
            </Link>
            <Link to="/settings/book" className={styles.menuLink}>
              {t("navigation.book")}
            </Link>
            <Link to="/settings/data-management" className={styles.menuLink}>
              {t("settings.dataManagement")}
            </Link>
            <Link to="/privacy" className={styles.menuLink}>
              {t("privacy.title")}
            </Link>
          </Flex>
          <section className={styles.content}>
            <Outlet />
          </section>
        </div>
      </Flex>
    </Container>
  )
}

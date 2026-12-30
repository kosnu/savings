import { Link } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"

import { Flex } from "../../../components/layout/Layout"
import { Separator } from "../../../components/misc/Surface"
import { Text } from "../../../components/misc/Typography"

import styles from "./SettingsOverview.module.css"

export function SettingsOverview() {
  const { t } = useTranslation()

  return (
    <Flex direction="column" gap="4">
      <nav aria-label={t("settings.overviewLinks")}>
        <Flex direction="column" gap="0">
          <Link to="/settings/account" className={styles.itemLink}>
            <Flex direction="column" gap="1">
              <Text as="span" size="4" weight="medium" className={styles.itemTitle}>
                {t("navigation.account")}
              </Text>
              <Text as="span" size="3" color="gray">
                {t("settings.accountDescription")}
              </Text>
            </Flex>
          </Link>
          <Separator />
          <Link to="/settings/connected-apps" className={styles.itemLink}>
            <Flex direction="column" gap="1">
              <Text as="span" size="4" weight="medium" className={styles.itemTitle}>
                {t("connectedApps.heading")}
              </Text>
              <Text as="span" size="3" color="gray">
                {t("connectedApps.description")}
              </Text>
            </Flex>
          </Link>
          <Separator />
          <Link to="/settings/appearance" className={styles.itemLink}>
            <Flex direction="column" gap="1">
              <Text as="span" size="4" weight="medium" className={styles.itemTitle}>
                {t("navigation.appearance")}
              </Text>
              <Text as="span" size="3" color="gray">
                {t("settings.appearanceDescription")}
              </Text>
            </Flex>
          </Link>
          <Separator />
          <Link to="/settings/book" className={styles.itemLink}>
            <Flex direction="column" gap="1">
              <Text as="span" size="4" weight="medium" className={styles.itemTitle}>
                {t("navigation.book")}
              </Text>
              <Text as="span" size="3" color="gray">
                {t("settings.bookDescription")}
              </Text>
            </Flex>
          </Link>
          <Separator />
          <Link to="/settings/data-management" className={styles.itemLink}>
            <Flex direction="column" gap="1">
              <Text as="span" size="4" weight="medium" className={styles.itemTitle}>
                {t("settings.dataManagement")}
              </Text>
              <Text as="span" size="3" color="gray">
                {t("exportPayments.description")}
              </Text>
            </Flex>
          </Link>
        </Flex>
      </nav>
    </Flex>
  )
}

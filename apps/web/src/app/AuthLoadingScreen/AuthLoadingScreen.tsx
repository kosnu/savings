import { useTranslation } from "react-i18next"

import { Flex } from "../../components/layout/Layout"
import { Logo } from "../../components/misc/Logo"
import { Text } from "../../components/misc/Typography"

import styles from "./AuthLoadingScreen.module.css"

export function AuthLoadingScreen() {
  const { t } = useTranslation()

  return (
    <Flex
      as="output"
      align="center"
      direction="column"
      gap="3"
      justify="center"
      className={styles.loading}
      aria-live="polite"
    >
      <Logo width={96} height={96} animated alt="" />
      <Text color="gray" size="2">
        {t("auth.loading")}
      </Text>
    </Flex>
  )
}

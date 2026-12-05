import { useTranslation } from "react-i18next"

import { Flex } from "../../../../components/layout/Layout"
import { Heading } from "../../../../components/misc/Typography"
import { ExportPayments } from "../ExportPayments"

export function DataManagementSettings() {
  const { t } = useTranslation()
  return (
    <Flex direction="column" gap="4">
      <Heading as="h2" size="5">
        {t("settings.dataManagement")}
      </Heading>
      <ExportPayments />
    </Flex>
  )
}

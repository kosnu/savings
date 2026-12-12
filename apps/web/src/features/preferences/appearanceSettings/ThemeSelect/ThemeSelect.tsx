import { useCallback } from "react"
import { useTranslation } from "react-i18next"

import { Select } from "../../../../components/inputs/Select"
import { Flex } from "../../../../components/layout/Layout"
import { Text } from "../../../../components/misc/Typography"
import { useTheme } from "../../../../providers/theme/ThemeProvider"
import { isThemePreference } from "../../../../providers/theme/types"

const selectId = "appearance-theme"

export function ThemeSelect() {
  const { changeTheme, themePreference } = useTheme()
  const { t } = useTranslation()

  const handleValueChange = useCallback(
    (nextTheme: string | null) => {
      if (isThemePreference(nextTheme)) changeTheme(nextTheme)
    },
    [changeTheme],
  )

  return (
    <Flex direction="column" gap="1" align="start">
      <Text as="label" htmlFor={selectId} size="2" weight="bold">
        {t("theme.label")}
      </Text>
      <Select
        id={selectId}
        items={[
          { value: "system", label: t("theme.system") },
          { value: "light", label: t("theme.light") },
          { value: "dark", label: t("theme.dark") },
        ]}
        value={themePreference}
        onValueChange={handleValueChange}
      />
    </Flex>
  )
}

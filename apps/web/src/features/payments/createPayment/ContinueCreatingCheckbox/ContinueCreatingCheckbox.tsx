import { useId } from "react"
import { useTranslation } from "react-i18next"

import { Checkbox } from "../../../../components/inputs/FormControls"
import { Flex } from "../../../../components/layout/Layout"
import { Text } from "../../../../components/misc/Typography"

interface ContinueCreatingCheckboxProps {
  checked: boolean
  onCheckedChange: (checked: boolean) => void
}

export function ContinueCreatingCheckbox({
  checked,
  onCheckedChange,
}: ContinueCreatingCheckboxProps) {
  const checkboxId = useId()
  const { t } = useTranslation()

  return (
    <Text as="label" size="2" htmlFor={checkboxId}>
      <Flex gap="2" align="center" minHeight={{ initial: "var(--space-7)", sm: "0" }}>
        <Checkbox
          id={checkboxId}
          checked={checked}
          onCheckedChange={(nextChecked) => onCheckedChange(nextChecked === true)}
        />
        {t("payments.create.continue")}
      </Flex>
    </Text>
  )
}

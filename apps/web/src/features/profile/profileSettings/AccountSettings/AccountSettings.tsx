import { Flex } from "../../../../components/layout/Layout"
import { DeleteAccount } from "../../deleteAccount/DeleteAccount"
import { AccountInformation } from "../AccountInformation"

export function AccountSettings() {
  return (
    <Flex direction="column" gap="4">
      <AccountInformation />
      <DeleteAccount headingLevel="h3" />
    </Flex>
  )
}

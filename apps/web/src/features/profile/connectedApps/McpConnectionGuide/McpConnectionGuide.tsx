import { Dialog } from "@base-ui/react/dialog"
import { useId } from "react"
import { useTranslation } from "react-i18next"

import { Button } from "../../../../components/buttons/ActionButton"
import { TextField } from "../../../../components/inputs/TextField"
import { Flex } from "../../../../components/layout/Layout"
import { Text } from "../../../../components/misc/Typography"
import { DialogPanel } from "../../../../components/overlay/DialogPanel"
import { useSnackbar } from "../../../../providers/snackbar/SnackbarProvider"

// 本番接続先を明示する。Previewの画面から勝手に本番への認可は開始しない。
const serverUrl = "https://mcp.burneto.com/mcp"

export function McpConnectionGuide() {
  const { t } = useTranslation()
  const { openSnackbar } = useSnackbar()
  const urlId = useId()

  async function copyUrl() {
    try {
      await navigator.clipboard.writeText(serverUrl)
      openSnackbar("success", t("connectedApps.guide.copied"))
    } catch {
      openSnackbar("error", t("connectedApps.guide.copyError"))
    }
  }

  return (
    <Flex align="start">
      <Dialog.Root>
        <Dialog.Trigger render={<Button variant="soft">{t("connectedApps.guide.title")}</Button>} />
        <DialogPanel
          title={t("connectedApps.guide.title")}
          description={t("connectedApps.guide.description")}
        >
          <Flex direction="column" gap="4">
            <Flex direction="column" gap="2">
              <Text as="label" htmlFor={urlId} weight="bold" size="2">
                {t("connectedApps.guide.url")}
              </Text>
              <TextField id={urlId} value={serverUrl} readOnly />
              <Flex justify="end">
                <Button variant="solid" onClick={() => void copyUrl()}>
                  {t("connectedApps.guide.copy")}
                </Button>
              </Flex>
            </Flex>
            <Flex direction="column" gap="2">
              <Text as="p" size="3">
                {t("connectedApps.guide.step1")}
              </Text>
              <Text as="p" size="3">
                {t("connectedApps.guide.step2")}
              </Text>
              <Text as="p" size="3">
                {t("connectedApps.guide.step3")}
              </Text>
            </Flex>
            <Text as="p" color="gray" size="2">
              {t("connectedApps.guide.disconnect")}
            </Text>
            <Flex justify="end">
              <Dialog.Close
                render={
                  <Button color="gray" variant="soft">
                    {t("connectedApps.guide.close")}
                  </Button>
                }
              />
            </Flex>
          </Flex>
        </DialogPanel>
      </Dialog.Root>
    </Flex>
  )
}

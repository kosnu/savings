import { Dialog } from "@base-ui/react/dialog"
import { useId } from "react"
import { useTranslation } from "react-i18next"

import { Button } from "../../../../components/buttons/ActionButton"
import { TextField } from "../../../../components/inputs/TextField"
import { Flex } from "../../../../components/layout/Layout"
import { Heading, Text } from "../../../../components/misc/Typography"
import { DialogPanel } from "../../../../components/overlay/DialogPanel"
import { useSnackbar } from "../../../../providers/snackbar/SnackbarProvider"

// 本番接続先を明示する。Previewの画面から勝手に本番への認可は開始しない。
const serverUrl = "https://mcp.burneto.com/mcp"

export function McpConnectionGuide() {
  const { t } = useTranslation()
  const { openSnackbar } = useSnackbar()
  const urlId = useId()
  const chatHeadingId = useId()
  const manualHeadingId = useId()
  const prompt = t("connectedApps.guide.prompt", { url: serverUrl })

  async function copyText(value: string, successMessage: string, errorMessage: string) {
    try {
      await navigator.clipboard.writeText(value)
      openSnackbar("success", successMessage)
    } catch {
      openSnackbar("error", errorMessage)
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
            <Flex as="section" aria-labelledby={chatHeadingId} direction="column" gap="2">
              <Heading as="h3" size="3" id={chatHeadingId}>
                {t("connectedApps.guide.chatTitle")}
              </Heading>
              <Text as="p" size="2" color="gray">
                {t("connectedApps.guide.chatDescription")}
              </Text>
              <Text as="p" size="3">
                {prompt}
              </Text>
              <Flex justify="end">
                <Button
                  variant="solid"
                  onClick={() =>
                    void copyText(
                      prompt,
                      t("connectedApps.guide.promptCopied"),
                      t("connectedApps.guide.promptCopyError"),
                    )
                  }
                >
                  {t("connectedApps.guide.copyPrompt")}
                </Button>
              </Flex>
            </Flex>
            <Flex as="section" aria-labelledby={manualHeadingId} direction="column" gap="2">
              <Heading as="h3" size="3" id={manualHeadingId}>
                {t("connectedApps.guide.manualTitle")}
              </Heading>
              <Text as="label" htmlFor={urlId} weight="bold" size="2">
                {t("connectedApps.guide.url")}
              </Text>
              <TextField id={urlId} value={serverUrl} readOnly />
              <Flex justify="end">
                <Button
                  variant="soft"
                  onClick={() =>
                    void copyText(
                      serverUrl,
                      t("connectedApps.guide.copied"),
                      t("connectedApps.guide.copyError"),
                    )
                  }
                >
                  {t("connectedApps.guide.copy")}
                </Button>
              </Flex>
              <Text as="p" size="3">
                {t("connectedApps.guide.step1")}
              </Text>
              <Text as="p" size="3">
                {t("connectedApps.guide.step2")}
              </Text>
            </Flex>
            <Text as="p" size="3">
              {t("connectedApps.guide.step3")}
            </Text>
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

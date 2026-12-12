import { Dialog } from "@base-ui/react/dialog"
import { useRef, useState } from "react"
import { useTranslation } from "react-i18next"

import { Button } from "../../../../components/buttons/ActionButton"
import { Callout } from "../../../../components/feedbacks/Callout"
import { Flex } from "../../../../components/layout/Layout"
import { Skeleton } from "../../../../components/misc/Surface"
import { Heading, Text } from "../../../../components/misc/Typography"
import { DialogPanel } from "../../../../components/overlay/DialogPanel"
import { deletionTime } from "../deletionTime"
import { useDeleteAccount } from "../useDeleteAccount"

import links from "../../../../components/misc/Typography/Typography.module.css"

const explanationKeys = [
  "deletion.scope",
  "deletion.shared",
  "deletion.restore",
  "deletion.estimate",
] as const

export function DeleteAccount({ headingLevel = "h2" }: { headingLevel?: "h2" | "h3" }) {
  const { t, i18n } = useTranslation()
  const { preview, error, isPreparing, isSubmitting, prepare, cancelPreparation, confirm } =
    useDeleteAccount()
  const [open, setOpen] = useState(false)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const requestsPaused = preview?.accepting_requests === false
  // 実際の日時と同じ言語で折り返し分の高さを確保する。
  const timePlaceholder = isPreparing ? deletionTime("2000-01-01T00:00:00Z", i18n.language) : null

  return (
    <Flex direction="column" gap="3">
      <Heading as={headingLevel} size="4">
        {t("deletion.heading")}
      </Heading>
      <Text as="p" size="2">
        {t("deletion.introduction")}
      </Text>
      <Dialog.Root
        open={open}
        onOpenChange={(value) => {
          if (isSubmitting) return
          setOpen(value)
          if (value) void prepare()
          else cancelPreparation()
        }}
      >
        <Dialog.Trigger
          render={
            <Button color="red" variant="soft">
              {t("deletion.open")}
            </Button>
          }
        />
        <DialogPanel
          initialFocus={cancelRef}
          title={t(requestsPaused ? "deletion.heading" : "deletion.confirmTitle")}
          description={
            <span aria-live="polite">
              {t(requestsPaused ? "deletion.requestsPaused" : "deletion.introduction")}
            </span>
          }
        >
          <Flex direction="column" gap="3">
            {error && <Callout>{t("deletion.prepareError")}</Callout>}
            {requestsPaused && (
              <a href="/privacy#privacy-contact" className={links.smallLink}>
                {t("privacy.contact.title")}
              </a>
            )}
            {(isPreparing || preview?.accepting_requests) && (
              <Flex
                direction="column"
                gap="3"
                role={isPreparing ? "status" : undefined}
                aria-label={isPreparing ? t("common.loading") : undefined}
              >
                <Skeleton loading={isPreparing} width="60%">
                  <Text as="p" weight="bold">
                    {preview?.email ?? "\u00A0"}
                  </Text>
                </Skeleton>
                {explanationKeys.map((key) => (
                  <Skeleton key={key} loading={isPreparing}>
                    <Text as="p" size="2">
                      {t(key)}
                    </Text>
                  </Skeleton>
                ))}
                <Skeleton loading={isPreparing}>
                  <Text as="p" size="2">
                    {t("deletion.deadline")}:{" "}
                    {preview ? deletionTime(preview.delete_after, i18n.language) : timePlaceholder}
                  </Text>
                </Skeleton>
                <Skeleton loading={isPreparing}>
                  <Text as="p" size="2">
                    {t("deletion.purgeAfter")}:{" "}
                    {preview ? deletionTime(preview.purge_after, i18n.language) : timePlaceholder}
                  </Text>
                </Skeleton>
              </Flex>
            )}
            <Flex justify="end" gap="3" wrap="wrap" mt="3">
              <Dialog.Close
                render={
                  <Button
                    ref={cancelRef}
                    type="button"
                    color="gray"
                    variant="soft"
                    disabled={isSubmitting}
                  >
                    {t("common.cancel")}
                  </Button>
                }
              />
              {error && (
                <Button
                  variant="soft"
                  disabled={isPreparing || isSubmitting}
                  onClick={() => {
                    void prepare()
                  }}
                >
                  {t("common.retry")}
                </Button>
              )}
              {isPreparing && (
                <Skeleton>
                  <Button type="button" disabled>
                    {t("deletion.confirm")}
                  </Button>
                </Skeleton>
              )}
              {preview?.accepting_requests && (
                <Button
                  type="button"
                  color="red"
                  variant="solid"
                  disabled={isSubmitting}
                  loading={isSubmitting}
                  onClick={confirm}
                >
                  {t("deletion.confirm")}
                </Button>
              )}
            </Flex>
          </Flex>
        </DialogPanel>
      </Dialog.Root>
    </Flex>
  )
}

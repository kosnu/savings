import { TriangleAlert as ExclamationTriangleIcon } from "lucide-react"
import { useRef, useState } from "react"
import { useTranslation } from "react-i18next"

import { Button } from "../../../../components/buttons/ActionButton"
import { Flex } from "../../../../components/layout/Layout"
import { Callout, Skeleton } from "../../../../components/misc/Surface"
import { Heading, Link, Text } from "../../../../components/misc/Typography"
import { Dialog } from "../../../../components/overlay/Dialog"
import { deletionTime } from "../deletionTime"
import { useDeleteAccount } from "../useDeleteAccount"

export function DeleteAccount({ headingLevel = "h2" }: { headingLevel?: "h2" | "h3" }) {
  const { t, i18n } = useTranslation()
  const { preview, error, isPreparing, isSubmitting, prepare, cancelPreparation, confirm } =
    useDeleteAccount()
  const [open, setOpen] = useState(false)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const requestsPaused = preview?.accepting_requests === false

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
        <Dialog.Content maxWidth="600px" initialFocus={cancelRef}>
          <Dialog.Title>
            {t(requestsPaused ? "deletion.heading" : "deletion.confirmTitle")}
          </Dialog.Title>
          <Dialog.Description size="2" mb="4" aria-live="polite">
            {t(requestsPaused ? "deletion.requestsPaused" : "deletion.introduction")}
          </Dialog.Description>
          <Flex direction="column" gap="3">
            {isPreparing && (
              <output aria-label={t("common.loading")}>
                <Flex direction="column" gap="3">
                  <Skeleton height="24px" width="60%" />
                  <Skeleton height="80px" />
                  <Skeleton height="24px" width="80%" />
                </Flex>
              </output>
            )}
            {error && (
              <Callout.Root color="red" variant="surface" size="1" role="alert">
                <Callout.Icon>
                  <ExclamationTriangleIcon size={15} />
                </Callout.Icon>
                <Callout.Text>{t("deletion.prepareError")}</Callout.Text>
              </Callout.Root>
            )}
            {requestsPaused && (
              <Link href="/privacy#privacy-contact" size="2">
                {t("privacy.contact.title")}
              </Link>
            )}
            {preview?.accepting_requests && (
              <>
                <Text as="p" weight="bold">
                  {preview.email}
                </Text>
                <Text as="p" size="2">
                  {t("deletion.scope")}
                </Text>
                <Text as="p" size="2">
                  {t("deletion.shared")}
                </Text>
                <Text as="p" size="2">
                  {t("deletion.restore")}
                </Text>
                <Text as="p" size="2">
                  {t("deletion.estimate")}
                </Text>
                <Text as="p" size="2">
                  {t("deletion.deadline")}: {deletionTime(preview.delete_after, i18n.language)}
                </Text>
                <Text as="p" size="2">
                  {t("deletion.purgeAfter")}: {deletionTime(preview.purge_after, i18n.language)}
                </Text>
              </>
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
        </Dialog.Content>
      </Dialog.Root>
    </Flex>
  )
}

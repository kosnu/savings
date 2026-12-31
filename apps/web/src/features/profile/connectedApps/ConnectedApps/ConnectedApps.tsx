import { Dialog } from "@base-ui/react/dialog"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useRef, useState } from "react"
import { useTranslation } from "react-i18next"

import { Button } from "../../../../components/buttons/ActionButton"
import { Callout } from "../../../../components/feedbacks/Callout"
import { Flex } from "../../../../components/layout/Layout"
import { Separator, Skeleton } from "../../../../components/misc/Surface"
import { Heading, Text } from "../../../../components/misc/Typography"
import { DialogPanel } from "../../../../components/overlay/DialogPanel"
import { useSupabaseSession } from "../../../../providers/supabase/useSupabaseSession"
import { McpConnectionGuide } from "../McpConnectionGuide"
import { fetchConnections, revokeConnection } from "../mcpConnections"

const scopeKeys = {
  "household:read": "connectedApps.scope.read",
  "payments:create": "connectedApps.scope.create",
  "payments:update": "connectedApps.scope.update",
  "payments:delete": "connectedApps.scope.delete",
} as const

export function ConnectedApps() {
  const { t } = useTranslation()
  const { session } = useSupabaseSession()
  const userId = session?.user.id
  const queryClient = useQueryClient()
  const queryKey = ["mcpConnections", userId] as const
  const query = useQuery({ queryKey, queryFn: fetchConnections, enabled: Boolean(userId) })
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const selected = query.data?.find((connection) => connection.grant_id === selectedId) ?? null
  const cancelRef = useRef<HTMLButtonElement>(null)
  const mutation = useMutation({
    mutationFn: revokeConnection,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey }, { throwOnError: true })
      setSelectedId(null)
    },
  })

  return (
    <Flex direction="column" gap="4">
      <Heading as="h2" size="4">
        {t("connectedApps.heading")}
      </Heading>
      <Text as="p" color="gray" size="3">
        {t("connectedApps.description")}
      </Text>
      <McpConnectionGuide />
      {!userId || query.isError ? (
        <Flex direction="column" gap="2" align="start">
          <Callout>{t("connectedApps.loadError")}</Callout>
          <Button variant="soft" onClick={() => void query.refetch()} disabled={!userId}>
            {t("common.retry")}
          </Button>
        </Flex>
      ) : query.isPending ? (
        <Flex as="output" direction="column" gap="2" aria-label={t("common.loading")}>
          <Skeleton height="var(--line-height-4)" width="60%" />
          <Skeleton height="var(--line-height-3)" width="80%" />
        </Flex>
      ) : query.data.length === 0 ? (
        <Text as="p" color="gray">
          {t("connectedApps.empty")}
        </Text>
      ) : (
        <Flex direction="column" gap="3">
          {query.data.map((connection, index) => (
            <Flex key={connection.grant_id} direction="column" gap="3">
              {index > 0 && <Separator />}
              <Flex align="start" justify="between" gap="3" wrap="wrap">
                <Flex direction="column" gap="1">
                  <Text as="p" weight="bold" style={{ overflowWrap: "anywhere" }}>
                    {connection.client_name}
                  </Text>
                  {connection.scopes.map((scope) => (
                    <Text key={scope} as="p" size="2" color="gray">
                      {t(scopeKeys[scope])}
                    </Text>
                  ))}
                </Flex>
                <Button
                  color="red"
                  variant="soft"
                  aria-label={t("connectedApps.revokeNamed", { name: connection.client_name })}
                  onClick={() => {
                    mutation.reset()
                    setSelectedId(connection.grant_id)
                  }}
                >
                  {t("connectedApps.revoke")}
                </Button>
              </Flex>
            </Flex>
          ))}
        </Flex>
      )}
      <Dialog.Root
        open={selected !== null}
        onOpenChange={(open) => {
          if (!open && !mutation.isPending) setSelectedId(null)
        }}
      >
        {selected && (
          <DialogPanel
            initialFocus={cancelRef}
            title={t("connectedApps.confirm", { name: selected.client_name })}
            description={t("connectedApps.confirmDescription")}
          >
            <Flex direction="column" gap="3">
              {mutation.isError && <Callout>{t("connectedApps.revokeError")}</Callout>}
              <Flex justify="end" gap="3" wrap="wrap">
                <Dialog.Close
                  render={
                    <Button
                      ref={cancelRef}
                      color="gray"
                      variant="soft"
                      disabled={mutation.isPending}
                    >
                      {t("common.cancel")}
                    </Button>
                  }
                />
                <Button
                  color="red"
                  variant="solid"
                  loading={mutation.isPending}
                  disabled={mutation.isPending}
                  onClick={() => mutation.mutate(selected.grant_id)}
                >
                  {t("connectedApps.revoke")}
                </Button>
              </Flex>
            </Flex>
          </DialogPanel>
        )}
      </Dialog.Root>
    </Flex>
  )
}

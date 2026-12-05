import { TriangleAlert as ExclamationTriangleIcon } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { useTranslation } from "react-i18next"

import { Button, Spinner } from "../../../../components/buttons/ActionButton"
import { Flex } from "../../../../components/layout/Layout"
import { Callout } from "../../../../components/misc/Surface"

interface ProfileLoadErrorProps {
  onRetry: () => Promise<void> | void
}

export function ProfileLoadError({ onRetry }: ProfileLoadErrorProps) {
  const { t } = useTranslation()
  const retryButtonRef = useRef<HTMLButtonElement>(null)
  const shouldFocusRetryRef = useRef(false)
  const [isRetrying, setIsRetrying] = useState(false)

  useEffect(() => {
    if (!shouldFocusRetryRef.current || isRetrying) return

    shouldFocusRetryRef.current = false
    retryButtonRef.current?.focus({ preventScroll: true })
  }, [isRetrying])

  const handleRetry = async () => {
    if (isRetrying) return

    setIsRetrying(true)
    try {
      await onRetry()
    } catch {
      shouldFocusRetryRef.current = true
    } finally {
      setIsRetrying(false)
    }
  }

  return (
    <Flex direction="column" gap="3" align="start">
      <Callout.Root role="alert" color="red" variant="surface" size="1">
        <Callout.Icon>
          <ExclamationTriangleIcon size={15} />
        </Callout.Icon>
        <Callout.Text>{t("account.loadError")}</Callout.Text>
      </Callout.Root>
      <Button
        ref={retryButtonRef}
        type="button"
        variant="soft"
        size="2"
        disabled={isRetrying}
        aria-busy={isRetrying}
        onClick={() => void handleRetry()}
      >
        {isRetrying ? <Spinner aria-label={t("common.loadingSpinner")} /> : null}
        {t("profile.retry")}
      </Button>
    </Flex>
  )
}

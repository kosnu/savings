import { useEffect, useRef, useState } from "react"
import { useTranslation } from "react-i18next"

import { Button, Spinner } from "../../../../components/buttons/ActionButton"
import { Callout } from "../../../../components/feedbacks/Callout"
import { Flex } from "../../../../components/layout/Layout"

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
      <Callout>{t("account.loadError")}</Callout>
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

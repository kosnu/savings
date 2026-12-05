import { TriangleAlert as ExclamationTriangleIcon } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { useTranslation } from "react-i18next"

import { Button } from "../../components/buttons/ActionButton"
import { Container, Flex } from "../../components/layout/Layout"
import { Callout } from "../../components/misc/Surface"
import { Heading } from "../../components/misc/Typography"
import { startExplicitLogin } from "../../lib/explicitLogin"

interface SessionErrorProps {
  onRetry: () => void
  requiresSignIn?: boolean
}

export function SessionError({ onRetry, requiresSignIn = false }: SessionErrorProps) {
  const { t } = useTranslation()
  const headingRef = useRef<HTMLHeadingElement>(null)
  const [isSigningIn, setIsSigningIn] = useState(false)
  const [signInFailed, setSignInFailed] = useState(false)

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true })
  }, [])

  const signIn = async () => {
    if (isSigningIn) return

    setIsSigningIn(true)
    setSignInFailed(false)
    try {
      await startExplicitLogin()
    } catch {
      setIsSigningIn(false)
      setSignInFailed(true)
    }
  }

  return (
    <main>
      <Container p="4" size="2">
        <Flex direction="column" gap="4" align="start">
          <Heading ref={headingRef} as="h1" size="6" tabIndex={-1}>
            {t("auth.sessionErrorTitle")}
          </Heading>
          <Callout.Root role="alert" color="red" variant="surface" size="1">
            <Callout.Icon>
              <ExclamationTriangleIcon size={15} />
            </Callout.Icon>
            <Callout.Text>
              {t(
                signInFailed
                  ? "auth.signInFailed"
                  : requiresSignIn
                    ? "auth.sessionSignInRequired"
                    : "auth.sessionErrorDescription",
              )}
            </Callout.Text>
          </Callout.Root>
          {requiresSignIn ? (
            <Button
              type="button"
              variant="outline"
              loading={isSigningIn}
              onClick={() => void signIn()}
            >
              {t("auth.login")}
            </Button>
          ) : (
            <Button type="button" variant="soft" onClick={onRetry}>
              {t("common.retry")}
            </Button>
          )}
        </Flex>
      </Container>
    </main>
  )
}

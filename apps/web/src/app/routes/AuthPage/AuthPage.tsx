import { Link } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"

import { Button } from "../../../components/buttons/ActionButton"
import { Callout } from "../../../components/feedbacks/Callout"
import { Container, Flex } from "../../../components/layout/Layout"
import { Logo } from "../../../components/misc/Logo"
import { Heading, Text } from "../../../components/misc/Typography"
import { useAuthCallbackError } from "../../../utils/auth/useAuthCallbackError"
import { useSupabaseSignIn } from "../../../utils/auth/useSupabaseSignIn"

import links from "../../../components/misc/Typography/Typography.module.css"

export function AuthPage() {
  const { signIn: signInWithSupabase } = useSupabaseSignIn()
  const authError = useAuthCallbackError(window.location.href)
  const { t } = useTranslation()

  return (
    <main>
      <Container padded size="2">
        <Flex direction="column" gap="4">
          <Logo width={48} height={48} alt="" />
          <Heading as="h1" size="6">
            {t("auth.title")}
          </Heading>
          <Text as="p" size="3">
            {t("auth.startDescription")}
          </Text>
          {authError && (
            <Callout aria-live="polite">
              <Flex direction="column" gap="1">
                <Text color="red" size="3" weight="bold">
                  {t("auth.callbackErrorTitle")}
                </Text>
                <Text size="2">{t("auth.callbackErrorDescription")}</Text>
              </Flex>
            </Callout>
          )}
          <Flex direction="column" gap="3">
            <Button onClick={signInWithSupabase} variant="outline">
              {t("auth.login")}
            </Button>
            <Link className={links.smallLink} to="/privacy">
              {t("privacy.title")}
            </Link>
          </Flex>
        </Flex>
      </Container>
    </main>
  )
}

import { Link } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"

import { Container, Flex } from "../../../components/layout/Layout"
import { Heading, Text } from "../../../components/misc/Typography"

import links from "../../../components/misc/Typography/Typography.module.css"

const contactEmail = "support@burneto.com"

export function PrivacyPage() {
  const { t } = useTranslation()

  return (
    <main>
      <Container size="2" padded>
        <Flex direction="column" gap="4">
          <Link className={links.smallLink} to="/">
            {t("privacy.back", { appName: t("app.name") })}
          </Link>
          <Heading as="h1" size="6">
            {t("privacy.title")}
          </Heading>
          <Text as="p" size="3">
            {t("privacy.introduction", { appName: t("app.name") })}
          </Text>

          <Flex as="section" direction="column" gap="3" aria-labelledby="privacy-information">
            <Heading as="h2" size="4" weight="medium" id="privacy-information">
              {t("privacy.information.title")}
            </Heading>
            <Text as="p" size="3">
              {t("privacy.information.account")}
            </Text>
            <Text as="p" size="3">
              {t("privacy.information.records")}
            </Text>
            <Text as="p" size="3">
              {t("privacy.information.logs")}
            </Text>
          </Flex>

          <Flex as="section" direction="column" gap="3" aria-labelledby="privacy-transmission">
            <Heading as="h2" size="4" weight="medium" id="privacy-transmission">
              {t("privacy.transmission.title")}
            </Heading>
            <Text as="p" size="3">
              {t("privacy.transmission.authentication")}
            </Text>
            <Text as="p" size="3">
              {t("privacy.transmission.records")}
            </Text>
            <Text as="p" size="3">
              {t("privacy.transmission.delivery")}
            </Text>
            <Text as="p" size="3">
              {t("privacy.transmission.diagnostics")}
            </Text>
            <Text as="p" size="3">
              {t("privacy.transmission.contact")}
            </Text>
          </Flex>

          <Flex as="section" direction="column" gap="3" aria-labelledby="privacy-storage">
            <Heading as="h2" size="4" weight="medium" id="privacy-storage">
              {t("privacy.storage.title")}
            </Heading>
            <Text as="p" size="3">
              {t("privacy.storage.access")}
            </Text>
            <Text as="p" size="3">
              {t("privacy.storage.browser")}
            </Text>
            <Text as="p" size="3">
              {t("privacy.storage.deletion")}
            </Text>
            <Text as="p" size="3">
              {t("privacy.storage.retention")}
            </Text>
          </Flex>

          <Flex as="section" direction="column" gap="3" aria-labelledby="privacy-contact">
            <Heading as="h2" size="4" weight="medium" id="privacy-contact">
              {t("privacy.contact.title")}
            </Heading>
            <Text as="p" size="3">
              {t("privacy.contact.description")}
            </Text>
            <a className={links.link} href={`mailto:${contactEmail}`}>
              {contactEmail}
            </a>
            <Text as="p" size="3">
              {t("privacy.contact.reply")}
            </Text>
            <Text as="p" size="3">
              {t("privacy.contact.operator")}
            </Text>
          </Flex>
        </Flex>
      </Container>
    </main>
  )
}

import { ExclamationTriangleIcon } from "@radix-ui/react-icons"
import { Link, type ErrorComponentProps } from "@tanstack/react-router"
import { useEffect, useId } from "react"
import { useTranslation } from "react-i18next"

import { Button } from "../../../components/buttons/ActionButton"
import { Container, Flex } from "../../../components/layout/Layout"
import { Heading, Text } from "../../../components/misc/Typography"

import styles from "./ErrorPage.module.css"

export function ErrorPage({ error }: ErrorComponentProps) {
  const id = useId()
  const { t } = useTranslation()

  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <Container id={`error-page-${id}`} className={styles.page} size="2">
      <Flex align="start" direction="column" gap="4">
        <Flex align="center" gap="2">
          <ExclamationTriangleIcon aria-hidden width="22" height="22" />
          <Heading as="h1" size="5">
            {t("error.title")}
          </Heading>
        </Flex>
        <Text as="p" color="gray" size="3">
          {t("error.description")}
        </Text>
        <Flex gap="3" wrap="wrap">
          <Button type="button" onClick={() => window.location.reload()}>
            {t("error.reload")}
          </Button>
          <Link to="/" className={styles.home}>
            {t("error.goHome")}
          </Link>
        </Flex>
      </Flex>
    </Container>
  )
}

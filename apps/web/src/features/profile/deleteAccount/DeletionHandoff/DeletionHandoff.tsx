import { useTranslation } from "react-i18next"

import { Button, Spinner } from "../../../../components/buttons/ActionButton"
import { Callout } from "../../../../components/feedbacks/Callout"
import { Container, Flex } from "../../../../components/layout/Layout"
import { useDeletionHandoff, type DeletionHandoffOptions } from "../useDeletionHandoff"

export function DeletionHandoff(props: DeletionHandoffOptions) {
  const { t } = useTranslation()
  const { failure } = useDeletionHandoff(props)

  return (
    <main>
      <Container size="1" padded>
        <Flex direction="column" align="center" gap="3">
          {failure ? (
            <>
              <Callout>{t(failure.message)}</Callout>
              <Button variant="soft" onClick={failure.retry}>
                {t(failure.label)}
              </Button>
            </>
          ) : (
            <output aria-label={t("common.loading")}>
              <Spinner />
            </output>
          )}
        </Flex>
      </Container>
    </main>
  )
}

import { ArrowRightIcon, BarChartIcon, Pencil1Icon, TargetIcon } from "@radix-ui/react-icons"
import { Link } from "@tanstack/react-router"
import { Trans, useTranslation } from "react-i18next"

import { Container, Flex } from "../../../components/layout/Layout"
import { Logo } from "../../../components/misc/Logo"
import { Separator } from "../../../components/misc/Surface"
import { Heading, Text } from "../../../components/misc/Typography"
import { BudgetProgress } from "../../../features/budgets"
import { toCurrency } from "../../../utils/toCurrency"

import links from "../../../components/misc/Typography/Typography.module.css"
import styles from "./TopPage.module.css"

const exampleBudget = 100000
const exampleSpending = 68000

export function TopPage() {
  const { t } = useTranslation()
  const remaining = t("common.left", { amount: toCurrency(exampleBudget - exampleSpending) })

  return (
    <main className={styles.page}>
      <Container size="4" className={styles.container}>
        <Flex as="header" align="center" justify="between" gap="4" className={styles.header}>
          <Flex align="center" gap="2">
            <Logo width={32} height={32} alt="" />
            <Text size="4" weight="bold">
              {t("app.name")}
            </Text>
          </Flex>
          <Link to="/auth" className={styles.login}>
            {t("auth.login")}
            <ArrowRightIcon aria-hidden="true" />
          </Link>
        </Flex>

        <div className={styles.hero}>
          <Flex direction="column" align="start" gap="5" className={styles.heroCopy}>
            <Heading as="h1" size="7" className={styles.heroHeading}>
              <Trans t={t} i18nKey="introduction.heading" components={{ lineBreak: <wbr /> }} />
            </Heading>
            <Text as="p" size="3" className={styles.description}>
              {t("introduction.description", { appName: t("app.name") })}
            </Text>
            <Link to="/auth" className={styles.start}>
              {t("introduction.start", { appName: t("app.name") })}
              <ArrowRightIcon aria-hidden="true" />
            </Link>
          </Flex>

          <div className={styles.previewStage}>
            <figure className={styles.figure}>
              <Flex direction="column" className={styles.preview} gap="5">
                <Flex align="center" justify="between" gap="3">
                  <Text size="2" weight="bold">
                    {t("app.name")}
                  </Text>
                  <Text size="1" color="gray">
                    {t("introduction.example.preview")}
                  </Text>
                </Flex>
                <Flex direction="column" gap="2">
                  <Text as="p" size="2" color="gray">
                    {t("introduction.example.available")}
                  </Text>
                  <Text as="p" weight="bold" color="green" className={styles.amount}>
                    {remaining}
                  </Text>
                  <BudgetProgress
                    amount={exampleSpending}
                    budget={exampleBudget}
                    ariaLabel={t("summary.monthlyBudgetProgress")}
                    difference={remaining}
                  />
                </Flex>
                <dl className={styles.budgetDetails}>
                  <div>
                    <Text as="dt" size="1" color="gray">
                      {t("introduction.example.budget")}
                    </Text>
                    <Text as="dd" size="3" weight="medium">
                      {toCurrency(exampleBudget)}
                    </Text>
                  </div>
                  <div>
                    <Text as="dt" size="1" color="gray">
                      {t("payments.total.label")}
                    </Text>
                    <Text as="dd" size="3" weight="medium">
                      {toCurrency(exampleSpending)}
                    </Text>
                  </div>
                </dl>
                <Separator />
                <Flex direction="column" gap="3">
                  <Text as="p" size="2" weight="medium">
                    {t("introduction.example.categories")}
                  </Text>
                  <Flex as="ul" direction="column" gap="3" className={styles.categories}>
                    <li>
                      <span>{t("introduction.example.food")}</span>
                      <span>{toCurrency(32000)}</span>
                    </li>
                    <li>
                      <span>{t("introduction.example.shopping")}</span>
                      <span>{toCurrency(22000)}</span>
                    </li>
                    <li>
                      <span>{t("introduction.example.other")}</span>
                      <span>{toCurrency(14000)}</span>
                    </li>
                  </Flex>
                </Flex>
              </Flex>
              <Text as="figcaption" align="center" size="1" color="gray" className={styles.caption}>
                {t("introduction.example.caption")}
              </Text>
            </figure>
          </div>
        </div>

        <section className={styles.everyday} aria-labelledby="everyday-heading">
          <Flex direction="column" gap="3" className={styles.intro}>
            <Heading as="h2" id="everyday-heading" className={styles.sectionHeading}>
              {t("introduction.everyday.title")}
            </Heading>
            <Text as="p" size="3" color="gray">
              {t("introduction.everyday.description")}
            </Text>
          </Flex>
          <ol className={styles.steps}>
            <li>
              <Flex align="center" gap="3" className={styles.stepLabel}>
                <TargetIcon aria-hidden="true" />
                <Text size="2">01</Text>
              </Flex>
              <Heading as="h3" size="4">
                {t("introduction.everyday.budgetTitle")}
              </Heading>
              <Text as="p" size="3" color="gray">
                {t("introduction.example.description")}
              </Text>
            </li>
            <li>
              <Flex align="center" gap="3" className={styles.stepLabel}>
                <Pencil1Icon aria-hidden="true" />
                <Text size="2">02</Text>
              </Flex>
              <Heading as="h3" size="4">
                {t("introduction.everyday.recordTitle")}
              </Heading>
              <Text as="p" size="3" color="gray">
                {t("introduction.everyday.record")}
              </Text>
            </li>
            <li>
              <Flex align="center" gap="3" className={styles.stepLabel}>
                <BarChartIcon aria-hidden="true" />
                <Text size="2">03</Text>
              </Flex>
              <Heading as="h3" size="4">
                {t("introduction.everyday.reviewTitle")}
              </Heading>
              <Text as="p" size="3" color="gray">
                {t("introduction.everyday.review")}
              </Text>
            </li>
          </ol>
        </section>

        <div className={styles.closing}>
          <Link to="/auth" className={styles.start}>
            {t("introduction.start", { appName: t("app.name") })}
            <ArrowRightIcon aria-hidden="true" />
          </Link>
        </div>
        <Flex
          as="footer"
          align="center"
          justify="between"
          gap="3"
          wrap="wrap"
          className={styles.footer}
        >
          <Text as="p" size="1" color="gray">
            {t("app.name")}
          </Text>
          <Link className={links.smallLink} to="/privacy">
            {t("privacy.title")}
          </Link>
        </Flex>
      </Container>
    </main>
  )
}

import { Pencil1Icon, PlusIcon, TrashIcon } from "@radix-ui/react-icons"
import { Fragment, Suspense } from "react"
import { ErrorBoundary } from "react-error-boundary"
import { useTranslation } from "react-i18next"

import { Button } from "../../../../components/buttons/ActionButton"
import { Box, Flex } from "../../../../components/layout/Layout"
import { Badge, Separator, Skeleton } from "../../../../components/misc/Surface"
import { Text } from "../../../../components/misc/Typography"
import { i18next } from "../../../../i18n"
import { toCurrency } from "../../../../utils/toCurrency"
import { CreateCategoryModal } from "../../createCategory/CreateCategoryModal"
import { DeleteCategoryModal } from "../../deleteCategory/DeleteCategoryModal"
import type { CategorySettingsItem } from "../../listCategorySettings/types"
import { useCategorySettingsItems } from "../../listCategorySettings/useCategorySettingsItems"
import { UpdateCategoryNameModal } from "../../updateCategoryName/UpdateCategoryNameModal"

import styles from "./CategorySettingsList.module.css"

export function CategorySettingsList() {
  const { t } = useTranslation()

  return (
    <Flex direction="column" gap="3">
      <ErrorBoundary
        fallback={
          <Text color="red" role="alert">
            {t("categories.loadError")}
          </Text>
        }
      >
        <Suspense fallback={<CategorySettingsLoadingRows />}>
          <CategorySettingsListContent />
        </Suspense>
      </ErrorBoundary>
    </Flex>
  )
}

function CategorySettingsListContent() {
  const { data: items } = useCategorySettingsItems()
  const currentPinnedCount = countPinnedItems(items)
  const { t } = useTranslation()

  return (
    <Flex direction="column" gap="2">
      <CategorySettingsTitle currentPinnedCount={currentPinnedCount} />
      {items.length === 0 ? (
        <Text color="gray">{t("categories.empty")}</Text>
      ) : (
        <div className={styles.grid}>
          <CategorySettingsHeader />
          {items.map((item) => (
            <Fragment key={item.category.id}>
              <Separator className={styles.separator} orientation="horizontal" size="4" />
              <CategorySettingsRow item={item} currentPinnedCount={currentPinnedCount} />
            </Fragment>
          ))}
        </div>
      )}
    </Flex>
  )
}

function CategorySettingsTitle({ currentPinnedCount }: { currentPinnedCount: number }) {
  const { t } = useTranslation()

  return (
    <Flex align="center" gap="3" justify="between">
      <Text as="p" size="4" weight="medium">
        {t("categories.title")}
      </Text>
      <CreateCategoryModal currentPinnedCount={currentPinnedCount} />
    </Flex>
  )
}

function CategorySettingsHeader() {
  const { t } = useTranslation()

  return (
    <div className={styles.header}>
      <Text color="gray">{t("categories.name")}</Text>
      <Text color="gray">{t("categories.budget")}</Text>
      <Box aria-hidden />
    </div>
  )
}

function CategorySettingsLoadingRows() {
  const { t } = useTranslation()

  return (
    <Flex aria-label={t("categories.loadingSettings")} direction="column" gap="2">
      <Flex align="center" gap="3" justify="between">
        <Skeleton loading>
          <Text as="p" size="4" weight="medium">
            {t("categories.title")}
          </Text>
        </Skeleton>
        <Skeleton loading>
          <Button disabled variant="soft">
            <PlusIcon aria-hidden />
            {t("categories.create")}
          </Button>
        </Skeleton>
      </Flex>
      <div className={styles.grid}>
        <CategorySettingsHeader />
        {[0, 1, 2].map((row) => (
          <Fragment key={row}>
            <Separator className={styles.separator} size="4" decorative />
            <CategorySettingsRow />
          </Fragment>
        ))}
      </div>
    </Flex>
  )
}

type CategoryRowProps =
  | { item: CategorySettingsItem; currentPinnedCount: number }
  | {
      item?: undefined
      currentPinnedCount?: undefined
    }

function CategorySettingsRow(props: CategoryRowProps) {
  const { t } = useTranslation()
  const { item } = props
  const budget = item ? (
    <CategoryBudgetText item={item} />
  ) : (
    <Skeleton>
      <Text>¥0,000</Text>
    </Skeleton>
  )

  return (
    <div
      className={styles.row}
      aria-hidden={item ? undefined : true}
      aria-label={item ? t("categories.rowSettings", { name: item.category.name }) : undefined}
    >
      <Flex align="center" gap="3" justify="between">
        <Flex direction="column" gap="1" minWidth="0">
          {item ? (
            <CategoryNameCell item={item} />
          ) : (
            <Skeleton>
              <Text>{t("categories.namePlaceholder")}</Text>
            </Skeleton>
          )}
          <Box display={{ initial: "block", sm: "none" }}>{budget}</Box>
        </Flex>
        <CategoryActionsCell {...props} placement="mobile" />
      </Flex>
      <Box display={{ initial: "none", sm: "block" }}>{budget}</Box>
      <CategoryActionsCell {...props} placement="desktop" />
    </div>
  )
}

function CategoryNameCell({ item }: { item: CategorySettingsItem }) {
  return (
    <Flex align="center" gap="2" minWidth="0">
      <Text>{item.category.name}</Text>
      {item.pinned && <PinBadge />}
    </Flex>
  )
}

function CategoryBudgetText({ item }: { item: CategorySettingsItem }) {
  return (
    <Text color={item.budgetStatus === "amount" ? undefined : "gray"}>{formatBudget(item)}</Text>
  )
}

function CategoryActionsCell({
  item,
  currentPinnedCount,
  placement,
}: CategoryRowProps & { placement: "mobile" | "desktop" }) {
  const { t } = useTranslation()
  const display =
    placement === "mobile"
      ? { initial: "flex" as const, sm: "none" as const }
      : { initial: "none" as const, sm: "flex" as const }

  return (
    <Flex align="center" display={display} flexShrink="0" gap="2">
      {item ? (
        <>
          <UpdateCategoryNameModal
            category={{
              ...item.category,
              pinned: item.pinned,
              budgetStatus: item.budgetStatus,
              budgetAmount: item.budgetAmount,
            }}
            currentPinnedCount={currentPinnedCount}
          />
          <DeleteCategoryModal category={item.category} />
        </>
      ) : (
        <>
          <Skeleton>
            <Button disabled size="1" variant="ghost">
              <Pencil1Icon />
              {t("categories.edit")}
            </Button>
          </Skeleton>
          <Skeleton>
            <Button disabled size="1" variant="ghost">
              <TrashIcon />
              {t("categories.delete")}
            </Button>
          </Skeleton>
        </>
      )}
    </Flex>
  )
}

function countPinnedItems(items: CategorySettingsItem[]): number {
  return items.filter((item) => item.pinned).length
}

function formatBudget(item: CategorySettingsItem): string {
  if (item.budgetStatus === "none") {
    return i18next.t("common.noBudget")
  }

  if (item.budgetStatus === "unset" || item.budgetAmount === null) {
    return i18next.t("common.notSet")
  }

  return toCurrency(item.budgetAmount)
}

function PinBadge() {
  const { t } = useTranslation()

  return (
    <Badge color="blue" variant="soft">
      {t("categories.pin")}
    </Badge>
  )
}

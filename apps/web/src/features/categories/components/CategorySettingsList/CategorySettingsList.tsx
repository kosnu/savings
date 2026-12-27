import { Pencil1Icon, PlusIcon, TrashIcon } from "@radix-ui/react-icons"
import type { TFunction } from "i18next"
import { Fragment, Suspense } from "react"
import { ErrorBoundary } from "react-error-boundary"
import { useTranslation } from "react-i18next"

import { Button } from "../../../../components/buttons/ActionButton"
import { Flex } from "../../../../components/layout/Layout"
import { Badge, Separator, Skeleton } from "../../../../components/misc/Surface"
import { Text } from "../../../../components/misc/Typography"
import { toCurrency } from "../../../../utils/toCurrency"
import { CreateCategoryModal } from "../../createCategory/CreateCategoryModal"
import { DeleteCategoryModal } from "../../deleteCategory/DeleteCategoryModal"
import { formatCategoryLabel } from "../../formatCategoryLabel"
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
              <Separator className={styles.separator} />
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
            <Separator className={styles.separator} decorative />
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
    <Skeleton className={styles.cellPlaceholder}>
      <Text>¥0,000</Text>
    </Skeleton>
  )

  return (
    <div
      className={styles.row}
      aria-hidden={item ? undefined : true}
      aria-label={item ? t("categories.rowSettings", { name: item.category.name }) : undefined}
    >
      <div className={styles.name}>
        {item ? (
          <CategoryNameCell item={item} />
        ) : (
          <Skeleton className={styles.cellPlaceholder}>
            <Text>{t("categories.namePlaceholder")}</Text>
          </Skeleton>
        )}
      </div>
      {budget}
      <CategoryActionsCell {...props} />
    </div>
  )
}

function CategoryNameCell({ item }: { item: CategorySettingsItem }) {
  return (
    <Flex align="center" gap="2" minWidth="0">
      <Text>{formatCategoryLabel(item.category.name, item.category.emoji)}</Text>
      {item.pinned && <PinBadge />}
    </Flex>
  )
}

function CategoryBudgetText({ item }: { item: CategorySettingsItem }) {
  const { t } = useTranslation()

  return (
    <Text color={item.budgetStatus === "amount" ? undefined : "gray"}>{formatBudget(item, t)}</Text>
  )
}

function CategoryActionsCell({ item, currentPinnedCount }: CategoryRowProps) {
  const { t } = useTranslation()
  return (
    <Flex align="center" className={styles.actions} gap="2">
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

function formatBudget(item: CategorySettingsItem, t: TFunction): string {
  if (item.budgetStatus === "none") {
    return t("common.noBudget")
  }

  if (item.budgetStatus === "unset" || item.budgetAmount === null) {
    return t("common.notSet")
  }

  return toCurrency(item.budgetAmount)
}

function PinBadge() {
  const { t } = useTranslation()

  return <Badge color="blue">{t("categories.pin")}</Badge>
}

import { Popover } from "@base-ui/react/popover"
import { Cross1Icon, FaceIcon, MagnifyingGlassIcon } from "@radix-ui/react-icons"
import { defaultEmojiDataResolver, EmojiPicker } from "frimousse"
import { useRef, useState } from "react"
import { useTranslation } from "react-i18next"

import { Button, IconButton } from "../../../../components/buttons/ActionButton"
import { Callout } from "../../../../components/feedbacks/Callout"
import { TextField } from "../../../../components/inputs/TextField"
import { Flex } from "../../../../components/layout/Layout"
import { Skeleton } from "../../../../components/misc/Surface"
import { Text } from "../../../../components/misc/Typography"
import { MOBILE_OVERLAY_MEDIA_QUERY } from "../../../../components/overlay/constants"
import { PopoverPanel } from "../../../../components/overlay/PopoverPanel"
import { toAppLanguage } from "../../../../i18n"
import { useMediaQuery } from "../../../../utils/useMediaQuery"

import styles from "./CategoryEmojiPicker.module.css"

interface CategoryEmojiPickerProps {
  disabled: boolean
  onSelect: (emoji: string) => void
  emojibaseUrl?: string
}

export function CategoryEmojiPicker({
  disabled,
  onSelect,
  emojibaseUrl,
}: CategoryEmojiPickerProps) {
  const { i18n, t } = useTranslation()
  const mobile = useMediaQuery(MOBILE_OVERLAY_MEDIA_QUERY)
  const viewport = useRef<HTMLDivElement>(null)
  const [state, setState] = useState<"closed" | "open" | "error" | "retry">("closed")
  const title = t("categories.emojiPicker")

  const closeButton = (
    <Popover.Close
      render={
        <IconButton variant="ghost" color="gray" aria-label={t("common.close", { target: title })}>
          <Cross1Icon aria-hidden />
        </IconButton>
      }
    />
  )

  return (
    <Popover.Root
      open={!disabled && state !== "closed"}
      onOpenChange={(open) => setState(open ? "open" : "closed")}
    >
      <Popover.Trigger disabled={disabled} render={<Button type="button" variant="soft" />}>
        <FaceIcon aria-hidden />
        {t("categories.pickEmoji")}
      </Popover.Trigger>
      <PopoverPanel aria-label={title}>
        {state === "error" ? (
          <Flex direction="column" gap="3">
            <Flex gap="3" align="center">
              <Callout>{t("categories.emojiLoadError")}</Callout>
              {closeButton}
            </Flex>
            <Button autoFocus type="button" variant="soft" onClick={() => setState("retry")}>
              {t("common.retry")}
            </Button>
          </Flex>
        ) : (
          <EmojiPicker.Root
            className={styles.picker}
            columns={mobile ? 6 : 8}
            locale={toAppLanguage(i18n.resolvedLanguage)}
            emojibaseUrl={emojibaseUrl}
            resolveEmojiData={async (locale, options) => {
              try {
                return await defaultEmojiDataResolver(locale, options)
              } catch (error) {
                // 閉じたピッカーや変更前の言語に対する読み込みの中断は通知しない。
                if (!options.signal?.aborted) setState("error")
                throw error
              }
            }}
            onEmojiSelect={({ emoji }) => {
              onSelect(emoji)
              setState("closed")
            }}
          >
            <Flex gap="3" align="center">
              <Flex flexGrow={1} minWidth={0} direction="column">
                <TextField
                  render={<EmojiPicker.Search />}
                  autoFocus={state === "retry"}
                  onChange={() => {
                    if (viewport.current) viewport.current.scrollTop = 0
                  }}
                  type="search"
                  size="largeOnMobile"
                  leadingIcon={<MagnifyingGlassIcon />}
                  aria-label={t("categories.searchEmoji")}
                  placeholder={t("categories.searchEmoji")}
                  onKeyDown={(event) => {
                    if (event.nativeEvent.isComposing) event.stopPropagation()
                  }}
                />
              </Flex>
              {closeButton}
            </Flex>
            <EmojiPicker.Viewport ref={viewport} className={styles.viewport}>
              <EmojiPicker.Loading>
                <output aria-label={t("common.loading")}>
                  <Skeleton width="100%" height="100%" />
                </output>
              </EmojiPicker.Loading>
              <EmojiPicker.Empty>
                <Text as="output" size="2" color="gray">
                  {t("categories.noEmoji")}
                </Text>
              </EmojiPicker.Empty>
              <EmojiPicker.List aria-label={t("categories.emoji")} />
            </EmojiPicker.Viewport>
          </EmojiPicker.Root>
        )}
      </PopoverPanel>
    </Popover.Root>
  )
}

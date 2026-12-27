import { Popover } from "@base-ui/react/popover"
import {
  ChevronDownIcon,
  Cross1Icon,
  MagnifyingGlassIcon,
  PlusCircledIcon,
} from "@radix-ui/react-icons"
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

import sizes from "../../../../components/controlSize.module.css"
import select from "../../../../components/inputs/Select/Select.module.css"
import selection from "../../../../components/inputs/selectionTrigger.module.css"
import styles from "./CategoryEmojiPicker.module.css"

interface CategoryEmojiPickerProps {
  disabled: boolean
  value: string
  onChange: (emoji: string) => void
  emojibaseUrl?: string
}

export function CategoryEmojiPicker({
  disabled,
  value,
  onChange,
  emojibaseUrl,
}: CategoryEmojiPickerProps) {
  const { i18n, t } = useTranslation()
  const mobile = useMediaQuery(MOBILE_OVERLAY_MEDIA_QUERY)
  const closeRef = useRef<HTMLButtonElement>(null)
  const viewport = useRef<HTMLDivElement>(null)
  const [state, setState] = useState<"closed" | "open" | "error" | "retry">("closed")
  const open = !disabled && state !== "closed"
  const title = t("categories.emojiPicker")
  const closeButton = (
    <IconButton
      ref={closeRef}
      type="button"
      variant="ghost"
      color="gray"
      aria-label={t("common.close", { target: title })}
      onClick={() => setState("closed")}
    >
      <Cross1Icon aria-hidden />
    </IconButton>
  )

  function selectEmoji(emoji: string) {
    onChange(emoji)
    setState("closed")
  }

  const clearButton = value && (
    <Button type="button" variant="soft" color="gray" onClick={() => selectEmoji("")}>
      {t("categories.clearIcon")}
    </Button>
  )

  return (
    <Popover.Root open={open} onOpenChange={(nextOpen) => setState(nextOpen ? "open" : "closed")}>
      <Popover.Trigger
        type="button"
        disabled={disabled}
        data-size="2"
        data-muted={value ? undefined : true}
        className={`${sizes.control} ${sizes.field} ${selection.trigger} ${select.trigger} ${styles.trigger}`}
        aria-label={t("categories.pickIcon")}
        aria-description={value || t("common.notSet")}
      >
        <span className={`${select.value} ${styles.iconValue}`} aria-hidden>
          {value || <PlusCircledIcon />}
        </span>
        <span className={selection.icon} aria-hidden>
          <ChevronDownIcon />
        </span>
      </Popover.Trigger>
      <PopoverPanel aria-label={title} initialFocus={closeRef}>
        {state === "error" ? (
          <Flex direction="column" gap="3">
            <Flex gap="3" align="center">
              <Callout>{t("categories.emojiLoadError")}</Callout>
              {closeButton}
            </Flex>
            <Button autoFocus type="button" variant="soft" onClick={() => setState("retry")}>
              {t("common.retry")}
            </Button>
            {clearButton}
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
            onEmojiSelect={({ emoji }) => selectEmoji(emoji)}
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
            {clearButton}
          </EmojiPicker.Root>
        )}
      </PopoverPanel>
    </Popover.Root>
  )
}

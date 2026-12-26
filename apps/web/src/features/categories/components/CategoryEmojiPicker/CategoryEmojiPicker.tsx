import { Combobox } from "@base-ui/react/combobox"
import { ChevronDownIcon, Cross1Icon, MagnifyingGlassIcon } from "@radix-ui/react-icons"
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
import { toAppLanguage } from "../../../../i18n"
import { useMediaQuery } from "../../../../utils/useMediaQuery"

import sizes from "../../../../components/controlSize.module.css"
import selection from "../../../../components/inputs/selectionTrigger.module.css"
import panel from "../../../../components/overlay/PopoverPanel/PopoverPanel.module.css"
import styles from "./CategoryEmojiPicker.module.css"

interface CategoryEmojiPickerProps {
  disabled: boolean
  id?: string
  value: string
  "aria-describedby"?: string
  "aria-invalid"?: boolean
  onChange: (emoji: string) => void
  emojibaseUrl?: string
}

export function CategoryEmojiPicker({
  disabled,
  value,
  onChange,
  emojibaseUrl,
  ...inputProps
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

  return (
    <Combobox.Root
      disabled={disabled}
      modal={false}
      openOnInputClick={false}
      open={open}
      onOpenChange={(nextOpen) => setState(nextOpen ? "open" : "closed")}
    >
      <Combobox.InputGroup className={selection.group} aria-label={t("categories.icon")}>
        {/* アイコンの直接入力とピッカー内の検索は別々の値として扱う。 */}
        <TextField
          {...inputProps}
          className={selection.input}
          name="emoji"
          disabled={disabled}
          value={value}
          aria-label={t("categories.icon")}
          placeholder={t("categories.iconPlaceholder")}
          onChange={(event) => onChange(event.target.value)}
        />
        {/* 値は隣の入力欄が持つため、起動操作は button 本来の役割で伝える。 */}
        <Combobox.Trigger
          type="button"
          role={undefined}
          data-size="2"
          className={`${sizes.control} ${selection.trigger}`}
          aria-label={t("categories.pickEmoji")}
        >
          <Combobox.Icon className={selection.icon}>
            <ChevronDownIcon />
          </Combobox.Icon>
        </Combobox.Trigger>
      </Combobox.InputGroup>
      {open && (
        <Combobox.Portal>
          <Combobox.Positioner positionMethod="fixed" sideOffset={4} className={panel.positioner}>
            <Combobox.Popup aria-label={title} initialFocus={closeRef} className={panel.popup}>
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
                    onChange(emoji)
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
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      )}
    </Combobox.Root>
  )
}

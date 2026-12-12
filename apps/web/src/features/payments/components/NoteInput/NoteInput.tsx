import { Combobox } from "@base-ui/react/combobox"
import { type ComponentProps, useState } from "react"
import { useTranslation } from "react-i18next"

import { TextField } from "../../../../components/inputs/TextField"
import { useNoteSuggestions } from "../../useNoteSuggestions"

import styles from "./NoteInput.module.css"

interface Props {
  bookId: number
  autoFocus?: boolean
  disabled?: boolean
  id?: string
  size?: ComponentProps<typeof TextField>["size"]
  value: string
  onChange: (note: string) => void
}

export function NoteInput({ bookId, autoFocus, disabled, id, size, value, onChange }: Props) {
  const { t } = useTranslation()
  const [today, setToday] = useState(() => new Date())
  // 閉じている間は取得せず、編集開始時は既存のメモで絞り込まない。
  const [search, setSearch] = useState<string | null>(null)
  const items = useNoteSuggestions(bookId, today, disabled ? null : search)

  return (
    <Combobox.Root
      items={items}
      filter={null}
      value={null}
      inputValue={value}
      disabled={disabled}
      modal={false}
      open={items.length > 0}
      openOnInputClick={false}
      onOpenChange={(open, { reason }) => {
        if (reason !== "input-clear") setSearch((current) => (open ? (current ?? "") : null))
      }}
      onInputValueChange={(next, { reason }) => {
        // 閉じる際の選択値への復元で自由入力を上書きしない。
        if (reason === "input-change") setSearch(next)
        if (reason === "input-change" || reason === "item-press") onChange(next)
      }}
    >
      <Combobox.Input
        render={<TextField size={size} />}
        autoFocus={autoFocus}
        id={id}
        name="note"
        aria-label={t("payments.note.label")}
        onFocus={() => {
          setToday(new Date())
          setSearch("")
        }}
        onMouseDown={(event) => {
          if (event.button === 0 && event.currentTarget === document.activeElement) {
            setSearch(items.length ? null : "")
          }
        }}
        onBlur={() => setSearch(null)}
      />
      <Combobox.Portal>
        <Combobox.Positioner positionMethod="fixed" sideOffset={4} className={styles.positioner}>
          <Combobox.Popup className={styles.popup}>
            <Combobox.List>
              {(note: string) => (
                <Combobox.Item key={note} value={note} className={styles.item}>
                  {note}
                </Combobox.Item>
              )}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  )
}

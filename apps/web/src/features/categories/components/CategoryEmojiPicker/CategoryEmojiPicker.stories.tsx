import type { Meta, StoryObj } from "@storybook/react-vite"
import { useState } from "react"
import { expect, fn, userEvent, within } from "storybook/test"

import { i18next } from "../../../../i18n"
import { createEmojiHandlers } from "../../../../test/msw/handlers/emoji"
import { CategoryEmojiPicker } from "./CategoryEmojiPicker"

const meta = {
  title: "Features/Categories/Components/CategoryEmojiPicker",
  component: CategoryEmojiPicker,
  parameters: {
    layout: "centered",
    msw: { handlers: createEmojiHandlers() },
  },
  args: { disabled: false, value: "", onChange: fn() },
  render: (args) => {
    const [value, setValue] = useState(args.value)
    return (
      <CategoryEmojiPicker
        {...args}
        value={value}
        onChange={(emoji) => {
          setValue(emoji)
          args.onChange(emoji)
        }}
      />
    )
  },
} satisfies Meta<typeof CategoryEmojiPicker>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const Disabled: Story = { args: { disabled: true } }

async function openPicker(canvasElement: HTMLElement) {
  const field = within(canvasElement).getByRole("group", { name: i18next.t("categories.icon") })
  const trigger = within(field).getByRole("button", { name: i18next.t("categories.pickEmoji") })
  await userEvent.click(trigger)
  const dialog = await within(canvasElement.ownerDocument.body).findByRole("dialog", {
    name: i18next.t("categories.emojiPicker"),
  })
  await expect(trigger).toHaveAttribute("aria-controls", dialog.id)
  return within(dialog)
}

export const Expanded: Story = {
  play: async ({ canvasElement }) => {
    const picker = await openPicker(canvasElement)
    await expect((await picker.findAllByRole("gridcell"))[0]).toBeVisible()
  },
}

export const Empty: Story = {
  play: async ({ canvasElement }) => {
    const picker = await openPicker(canvasElement)
    await userEvent.type(picker.getByRole("searchbox"), "zzz")
    await expect(await picker.findByText(i18next.t("categories.noEmoji"))).toBeVisible()
  },
}

// frimousse が取得済みのデータを再利用するため、読み込み状態ごとに配信元を分ける。
const loadingUrl = "https://example.com/loading"
const errorUrl = "https://example.com/error"

export const Loading: Story = {
  args: { emojibaseUrl: loadingUrl },
  parameters: {
    msw: { handlers: createEmojiHandlers({ baseUrl: loadingUrl, durationOrMode: "infinite" }) },
  },
  play: async ({ canvasElement }) => {
    const picker = await openPicker(canvasElement)
    await expect(
      await picker.findByRole("status", { name: i18next.t("common.loading") }),
    ).toBeVisible()
  },
}

export const ErrorState: Story = {
  args: { emojibaseUrl: errorUrl },
  parameters: {
    msw: { handlers: createEmojiHandlers({ baseUrl: errorUrl, error: true }) },
  },
  play: async ({ canvasElement }) => {
    const picker = await openPicker(canvasElement)
    await expect(await picker.findByRole("alert")).toBeVisible()
  },
}

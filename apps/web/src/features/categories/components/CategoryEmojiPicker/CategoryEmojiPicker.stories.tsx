import type { Meta, StoryObj } from "@storybook/react-vite"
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
  args: { disabled: false, onSelect: fn() },
} satisfies Meta<typeof CategoryEmojiPicker>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const Disabled: Story = { args: { disabled: true } }

async function openPicker(canvasElement: HTMLElement) {
  await userEvent.click(within(canvasElement).getByRole("button"))
  return within(await within(canvasElement.ownerDocument.body).findByRole("dialog"))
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

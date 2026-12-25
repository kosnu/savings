import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, userEvent, waitFor, within } from "storybook/test"

import { i18next } from "../../../../i18n"
import { storyViewport } from "../../../../test/helpers/storyViewport"
import { createCategorySettingsHandlers } from "../../../../test/msw/handlers/categorySettings"
import { createEmojiHandlers } from "../../../../test/msw/handlers/emoji"
import { CategorySettingsList } from "./CategorySettingsList"

const meta = {
  title: "Features/Categories/Components/CategorySettingsList",
  component: CategorySettingsList,
  tags: ["visual-test"],
  parameters: {
    msw: {
      handlers: createCategorySettingsHandlers(),
    },
  },
} satisfies Meta<typeof CategorySettingsList>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  play: async ({ canvas }) => {
    await canvas.findByLabelText("Food category settings")
  },
}

export const EditEmojiByKeyboard: Story = {
  ...storyViewport(320, 568),
  tags: ["!visual-test", "browser-test"],
  play: async ({ canvas }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Edit Food category" }))
    const dialog = within(await within(document.body).findByRole("dialog"))
    const emoji = dialog.getByRole("textbox", { name: "Emoji" })
    await userEvent.type(emoji, "🍜")
    await expect(emoji).toHaveValue("🍜")
    await userEvent.click(dialog.getByRole("button", { name: "Save" }))
    await expect(await canvas.findByText("🍜 Food")).toBeVisible()
    await waitFor(async () => expect(within(document.body).queryByRole("dialog")).toBeNull())
    await userEvent.click(canvas.getByRole("button", { name: "Edit Food category" }))
    const savedEmoji = await within(document.body).findByRole("textbox", { name: "Emoji" })
    await expect(savedEmoji).toHaveValue("🍜")
    await userEvent.clear(savedEmoji)
    await userEvent.click(within(document.body).getByRole("button", { name: "Save" }))
    await expect(await canvas.findByText("Food")).toBeVisible()
  },
}

function emojiPickerViewport(width: number, height: number) {
  const viewport = storyViewport(width, height)
  return {
    ...viewport,
    parameters: {
      ...viewport.parameters,
      msw: { handlers: [...createCategorySettingsHandlers(), ...createEmojiHandlers()] },
    },
  }
}

export const DesktopEmojiPicker: Story = {
  ...emojiPickerViewport(1280, 900),
  tags: ["!visual-test", "browser-test"],
  play: async ({ canvas }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Edit Food category" }))
    const body = within(document.body)
    const form = within(await body.findByRole("dialog"))
    const emoji = form.getByRole("textbox", { name: "Emoji" })
    const trigger = form.getByRole("button", { name: "Choose emoji" })
    await userEvent.type(emoji, "🍽️")

    for (const action of ["trigger", "outside", "close", "escape"]) {
      await userEvent.click(trigger)
      const picker = await body.findByRole("dialog", { name: "Emoji picker" })
      const search = within(picker).getByRole("searchbox", { name: "Search emoji" })
      await userEvent.type(search, "ramen")
      if (action === "escape") await userEvent.keyboard("{Escape}")
      else if (action === "close") {
        await userEvent.click(within(picker).getByRole("button", { name: "Close Emoji picker" }))
      } else await userEvent.click(action === "trigger" ? trigger : emoji)
      await waitFor(async () => expect(picker).not.toBeInTheDocument())
      await expect(emoji).toHaveValue("🍽️")
      await waitFor(async () => expect(action === "outside" ? emoji : trigger).toHaveFocus())
    }

    await userEvent.keyboard("{Enter}")
    const search = await body.findByRole("searchbox", { name: "Search emoji" })
    await waitFor(async () => expect(search).toHaveFocus())
    await expect(search).toHaveValue("")
    await expect(await body.findByText("Food & drink")).toBeVisible()
    await expect(body.getByText("Travel & places")).toBeVisible()
    await userEvent.type(search, "sushi")
    await waitFor(async () => expect(body.getAllByRole("gridcell")).toHaveLength(1))
    await userEvent.keyboard("{Enter}")
    await waitFor(async () => expect(trigger).toHaveFocus())
    await expect(emoji).toHaveValue("🍣")
    await userEvent.click(form.getByRole("button", { name: "Save" }))
    await expect(await canvas.findByText("🍣 Food")).toBeVisible()
  },
}

export const MobileEmojiPicker: Story = {
  ...emojiPickerViewport(320, 568),
  tags: ["!visual-test", "browser-test", "dimension-test"],
  beforeEach: async () => {
    const language = i18next.language
    const saved = localStorage.getItem("appLanguage")
    await i18next.changeLanguage("ja")
    return async () => {
      await i18next.changeLanguage(language)
      if (saved === null) localStorage.removeItem("appLanguage")
      else localStorage.setItem("appLanguage", saved)
    }
  },
  play: async ({ canvas }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "カテゴリを作成" }))
    const body = within(document.body)
    const form = within(await body.findByRole("dialog"))
    const trigger = form.getByRole("button", { name: "絵文字を選ぶ" })
    await userEvent.click(trigger)
    const picker = await body.findByRole("dialog", { name: "絵文字ピッカー" })
    const list = within(picker)
    await expect(await list.findByText("飲食")).toBeVisible()
    await expect(list.getByText("旅行と場所")).toBeVisible()
    const bounds = picker.getBoundingClientRect()
    await expect(window.innerWidth).toBe(320)
    await expect(bounds.left).toBeGreaterThanOrEqual(0)
    await expect(bounds.right).toBeLessThanOrEqual(window.innerWidth)
    await expect(picker.scrollWidth).toBeLessThanOrEqual(picker.clientWidth)
    await userEvent.type(list.getByRole("searchbox", { name: "絵文字を検索" }), "自転車")
    await waitFor(async () => expect(list.getAllByRole("gridcell")).toHaveLength(1))
    await userEvent.click(list.getByRole("gridcell", { name: "自転車" }))
    await waitFor(async () => expect(trigger).toHaveFocus())
    const emoji = form.getByRole("textbox", { name: "絵文字" })
    await expect(emoji).toHaveValue("🚲")
    await userEvent.clear(emoji)
    await userEvent.type(emoji, "🚃")
    await expect(emoji).toHaveValue("🚃")
  },
}

export const Loading: Story = {
  play: async ({ canvasElement }) => {
    await expect(
      await within(canvasElement).findByLabelText("loading category settings"),
    ).toBeVisible()
  },
  parameters: { msw: { handlers: createCategorySettingsHandlers({ durationOrMode: "infinite" }) } },
}

export const FetchError: Story = {
  play: async ({ canvasElement }) => {
    await expect(
      await within(canvasElement).findByText("Could not load categories.", {}, { timeout: 5000 }),
    ).toBeVisible()
  },
  parameters: { msw: { handlers: createCategorySettingsHandlers({ error: true }) } },
}

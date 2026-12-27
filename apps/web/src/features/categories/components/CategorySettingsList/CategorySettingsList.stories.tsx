import type { Meta, StoryObj } from "@storybook/react-vite"
import { I18nextProvider } from "react-i18next"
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

async function expectIconBesideName(trigger: HTMLElement, name: HTMLElement) {
  const buttonBounds = trigger.getBoundingClientRect()
  const inputBounds = name.getBoundingClientRect()
  await expect(buttonBounds.right).toBeLessThanOrEqual(inputBounds.left)
  await expect(buttonBounds.top).toBeCloseTo(inputBounds.top)
  await expect(buttonBounds.bottom).toBeCloseTo(inputBounds.bottom)
  await expect(inputBounds.right).toBeLessThanOrEqual(window.innerWidth)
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
  tags: ["!visual-test", "browser-test", "dimension-test"],
  play: async ({ canvas }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Edit Food category" }))
    const body = within(document.body)
    const form = within(await body.findByRole("dialog"))
    const name = form.getByRole("textbox", { name: "Name" })
    const trigger = form.getByRole("button", { name: "Choose icon" })
    await expectIconBesideName(trigger, name)
    await userEvent.click(trigger)
    await userEvent.click(await body.findByRole("gridcell", { name: "Ramen" }))
    await expect(trigger).toHaveTextContent("🍜")

    for (const action of ["trigger", "outside", "close", "escape"]) {
      await userEvent.click(trigger)
      const picker = await body.findByRole("dialog", { name: "Emoji picker" })
      const search = within(picker).getByRole("searchbox", { name: "Search emoji" })
      await userEvent.type(search, "ramen")
      if (action === "escape") await userEvent.keyboard("{Escape}")
      else if (action === "close") {
        await userEvent.click(within(picker).getByRole("button", { name: "Close Emoji picker" }))
      } else await userEvent.click(action === "trigger" ? trigger : name)
      await waitFor(async () => expect(picker).not.toBeInTheDocument())
      await expect(trigger).toHaveTextContent("🍜")
      await waitFor(async () => expect(action === "outside" ? name : trigger).toHaveFocus())
    }

    await userEvent.keyboard("{Enter}")
    const search = await body.findByRole("searchbox", { name: "Search emoji" })
    await waitFor(async () =>
      expect(body.getByRole("button", { name: "Close Emoji picker" })).toHaveFocus(),
    )
    await userEvent.tab({ shift: true })
    await expect(search).toHaveFocus()
    await expect(search).toHaveValue("")
    await expect(await body.findByText("Food & drink")).toBeVisible()
    await expect(body.getByText("Travel & places")).toBeVisible()
    await userEvent.keyboard("sushi")
    await waitFor(async () => expect(body.getAllByRole("gridcell")).toHaveLength(1))
    await userEvent.keyboard("{Enter}")
    await waitFor(async () => expect(trigger).toHaveFocus())
    await expect(trigger).toHaveTextContent("🍣")
    await userEvent.click(form.getByRole("button", { name: "Save" }))
    await expect(await canvas.findByText("🍣 Food")).toBeVisible()
    await waitFor(async () => expect(body.queryByRole("dialog")).toBeNull())
    await userEvent.click(canvas.getByRole("button", { name: "Edit Food category" }))
    const saved = await body.findByRole("button", { name: "Choose icon" })
    await expect(saved).toHaveTextContent("🍣")
    const selectedWidth = saved.getBoundingClientRect().width
    await userEvent.click(saved)
    await userEvent.click(await body.findByRole("button", { name: "Clear icon" }))
    await waitFor(async () => expect(saved).toHaveFocus())
    await expect(saved).not.toHaveTextContent("Not set")
    await expect(saved).toHaveAccessibleDescription("Not set")
    await expect(saved.getBoundingClientRect().width).toBeCloseTo(selectedWidth)
    await userEvent.click(body.getByRole("button", { name: "Save" }))
    await expect(await canvas.findByText("Food")).toBeVisible()
  },
}

const japaneseI18n = i18next.cloneInstance({ lng: "ja" })

export const MobileEmojiPicker: Story = {
  ...emojiPickerViewport(320, 568),
  tags: ["!visual-test", "browser-test", "dimension-test"],
  decorators: [
    (Story) => (
      <I18nextProvider i18n={japaneseI18n}>
        <Story />
      </I18nextProvider>
    ),
  ],
  play: async ({ canvas }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "カテゴリを作成" }))
    const body = within(document.body)
    const form = within(await body.findByRole("dialog"))
    const trigger = form.getByRole("button", { name: "アイコンを選ぶ" })
    const name = form.getByRole("textbox", { name: "名前" })
    await expect(trigger).not.toHaveTextContent("未設定")
    await expect(trigger).toHaveAccessibleDescription("未設定")
    const unsetWidth = trigger.getBoundingClientRect().width
    await expectIconBesideName(trigger, name)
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
    const search = list.getByRole("searchbox", { name: "絵文字を検索" })
    await expect(search).not.toHaveFocus()
    await userEvent.type(search, "自転車")
    await waitFor(async () => expect(list.getAllByRole("gridcell")).toHaveLength(1))
    await userEvent.click(list.getByRole("gridcell", { name: "自転車" }))
    await waitFor(async () => expect(trigger).toHaveFocus())
    await expect(trigger).toHaveTextContent("🚲")
    await expect(trigger).toHaveAccessibleDescription("🚲")
    await expect(trigger.getBoundingClientRect().width).toBeCloseTo(unsetWidth)
    await expectIconBesideName(trigger, name)
    await userEvent.click(trigger)
    await userEvent.click(await body.findByRole("button", { name: "アイコンを解除" }))
    await waitFor(async () => expect(trigger).toHaveFocus())
    await expect(trigger).not.toHaveTextContent("未設定")
    await expect(trigger).toHaveAccessibleDescription("未設定")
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

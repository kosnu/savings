import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, userEvent, waitFor, within } from "storybook/test"

import { storyViewport } from "../../../../test/helpers/storyViewport"
import { createCategorySettingsHandlers } from "../../../../test/msw/handlers/categorySettings"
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
    const emoji = dialog.getByRole("combobox", { name: "Emoji" })
    emoji.focus()
    await userEvent.keyboard("{Enter}")
    await waitFor(async () => expect(dialog.getByRole("option", { name: "None" })).toHaveFocus())
    await userEvent.keyboard("{ArrowDown}{Enter}")
    await waitFor(async () => expect(emoji).toHaveFocus())
    await expect(emoji).toHaveTextContent("🍽️")
    await userEvent.keyboard("{Enter}")
    await dialog.findByRole("listbox")
    await userEvent.keyboard("{Escape}")
    await waitFor(async () => expect(emoji).toHaveFocus())
    await expect(emoji).toHaveTextContent("🍽️")
    await userEvent.click(dialog.getByRole("button", { name: "Cancel" }))
    await expect(await canvas.findByText("Food")).toBeVisible()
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

import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, userEvent, within } from "storybook/test"

import { storyViewport } from "../../../../test/helpers/storyViewport"
import { createAccountDeletionHandlers } from "../../../../test/msw/handlers/accountDeletion"
import { createProfileHandlers } from "../../../../test/msw/handlers/profile"
import { AccountSettings } from "./AccountSettings"

const meta = {
  title: "Features/Profile/AccountSettings",
  component: AccountSettings,
  tags: ["visual-test"],
} satisfies Meta<typeof AccountSettings>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  play: async ({ canvas }) => {
    await canvas.findByText("test@example.com")
  },
  parameters: {
    msw: {
      handlers: [
        ...createProfileHandlers(),
        ...createAccountDeletionHandlers({ preview: { response: { email: "test@example.com" } } }),
      ],
    },
  },
}

function loadingLayout(width: number, height: number): Story {
  const viewport = storyViewport(width, height)
  return {
    ...viewport,
    parameters: {
      ...viewport.parameters,
      msw: {
        handlers: [
          ...createProfileHandlers({ get: { durationOrMode: 700 } }),
          ...createAccountDeletionHandlers({ preview: { durationOrMode: 700 } }),
        ],
      },
    },
    play: async ({ canvas, canvasElement }) => {
      await canvas.findByLabelText("Loading")
      const open = canvas.getByRole("button", { name: "Schedule account deletion" })
      const before = open.getBoundingClientRect().top
      await canvas.findByText("test@example.com", {}, { timeout: 5000 })
      expect(Math.abs(open.getBoundingClientRect().top - before)).toBeLessThanOrEqual(8)

      await userEvent.click(open)
      const body = within(canvasElement.ownerDocument.body)
      const dialog = await body.findByRole("dialog")
      const confirmation = within(dialog)
      await confirmation.findByRole("status", { name: "Loading" })
      const cancel = confirmation.getByRole("button", { name: "Cancel" })
      const position = cancel.getBoundingClientRect()
      await confirmation.findByRole(
        "button",
        { name: "Confirm deletion schedule" },
        { timeout: 5000 },
      )
      expect(Math.abs(cancel.getBoundingClientRect().left - position.left)).toBeLessThanOrEqual(8)
      expect(Math.abs(cancel.getBoundingClientRect().top - position.top)).toBeLessThanOrEqual(20)
    },
  }
}

export const MobileLoadingLayout: Story = {
  ...loadingLayout(320, 568),
  tags: ["!visual-test", "browser-test", "dimension-test"],
}
export const DesktopLoadingLayout: Story = {
  ...loadingLayout(1280, 900),
  tags: ["!visual-test", "browser-test", "dimension-test"],
}

export const ProfileLoadError: Story = {
  parameters: { msw: { handlers: createProfileHandlers({ get: { error: true } }) } },
  play: async ({ canvas }) => {
    await canvas.findByRole("button", { name: "Try again" }, { timeout: 5000 })
  },
}

export const DeletionPaused: Story = {
  parameters: {
    msw: {
      handlers: [
        ...createProfileHandlers(),
        ...createAccountDeletionHandlers({ preview: { response: { accepting_requests: false } } }),
      ],
    },
  },
  play: async ({ canvas }) => {
    await canvas.findByText("test@example.com")
    await userEvent.click(canvas.getByRole("button", { name: "Schedule account deletion" }))
    await within(document.body).findByText("New deletion requests are currently unavailable.")
  },
}

import type { Meta, StoryObj } from "@storybook/react-vite"
import { userEvent, within } from "storybook/test"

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

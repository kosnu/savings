import type { Meta, StoryObj } from "@storybook/react-vite"
import { Plus as PlusIcon } from "lucide-react"
import { fn } from "storybook/test"

import { Button } from "../../components/buttons/ActionButton"
import { createStoryRouter } from "../../test/helpers/routerDecorator"
import { Header } from "./Header"

const meta = {
  title: "App/Header",
  component: Header,
  decorators: [createStoryRouter("/")],
} satisfies Meta<typeof Header>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  args: {
    onMenuClick: fn(),
  },
}

export const WithAction: Story = {
  args: {
    onMenuClick: fn(),
    action: (
      <Button>
        <PlusIcon size={15} aria-hidden />
        Create payment
      </Button>
    ),
  },
}

export const DesktopExpanded: Story = {
  args: { ...WithAction.args, desktopMenu: true, sidebarOpen: true },
}

export const DesktopCollapsed: Story = {
  args: { ...DesktopExpanded.args, sidebarOpen: false },
}

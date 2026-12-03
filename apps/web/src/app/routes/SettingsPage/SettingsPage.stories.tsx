import type { Meta, StoryObj } from "@storybook/react-vite"
import { createRoute } from "@tanstack/react-router"
import { expect, within } from "storybook/test"

import { BookSettings } from "../../../features/books"
import { DataManagementSettings } from "../../../features/payments"
import { AppearanceSettings } from "../../../features/preferences"
import { AccountSettings } from "../../../features/profile"
import { monthlyBudgets } from "../../../test/data/monthlyBudgets"
import { createStoryRouter } from "../../../test/helpers/routerDecorator"
import { createAccountDeletionHandlers } from "../../../test/msw/handlers/accountDeletion"
import { createBookHandlers } from "../../../test/msw/handlers/books"
import { createCategorySettingsHandlers } from "../../../test/msw/handlers/categorySettings"
import { createMonthlyBudgetHandlers } from "../../../test/msw/handlers/monthlyBudgets"
import { createProfileHandlers } from "../../../test/msw/handlers/profile"
import { SettingsOverview } from "../SettingsOverview"
import { SettingsPage } from "./SettingsPage"

const meta = {
  title: "Pages/SettingsPage",
  component: SettingsPage,
  tags: ["browser-test"],
} satisfies Meta<typeof SettingsPage>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  decorators: [
    createStoryRouter("/settings", (root, Story) => {
      const settingsRoute = createRoute({
        getParentRoute: () => root,
        path: "/settings",
        component: Story,
      })

      const settingsIndexRoute = createRoute({
        getParentRoute: () => settingsRoute,
        path: "/",
        component: SettingsOverview,
      })

      return [settingsRoute.addChildren([settingsIndexRoute])]
    }),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    expect(await canvas.findByRole("heading", { name: "Settings" })).toBeInTheDocument()
    expect(canvas.queryByText("Choose a setting to manage.")).not.toBeInTheDocument()
    expect(
      canvas.getByRole("link", {
        name: /Account.*Edit your display name, view your registered email address, or delete your account/,
      }),
    ).toHaveAttribute("href", "/settings/account")

    const appearanceOverviewLink = canvas
      .getAllByRole("link", { name: /Appearance/ })
      .find((link) => link.textContent?.includes("Manage language and theme."))
    expect(appearanceOverviewLink?.getAttribute("href")).toBe("/settings/appearance")

    const bookOverviewLink = canvas
      .getAllByRole("link", { name: /Book/ })
      .find((link) =>
        link.textContent?.includes(
          "View the current book and manage its monthly budget and categories.",
        ),
      )
    expect(bookOverviewLink?.getAttribute("href")).toBe("/settings/book")
    expect(canvas.getByRole("link", { name: "Settings" })).toHaveAttribute("href", "/settings")
    expect(canvas.getByRole("link", { name: "Account" })).toHaveAttribute(
      "href",
      "/settings/account",
    )
    expect(canvas.getByRole("link", { name: "Appearance" })).toHaveAttribute(
      "href",
      "/settings/appearance",
    )
    expect(canvas.getByRole("link", { name: "Book" })).toHaveAttribute("href", "/settings/book")
    expect(canvas.getByRole("link", { name: "Data management" })).toHaveAttribute(
      "href",
      "/settings/data-management",
    )
  },
}

export const PaymentExport: Story = {
  decorators: [
    createStoryRouter("/settings/data-management", (root, Story) => {
      const settingsRoute = createRoute({
        getParentRoute: () => root,
        path: "/settings",
        component: Story,
      })
      const dataManagementRoute = createRoute({
        getParentRoute: () => settingsRoute,
        path: "data-management",
        component: DataManagementSettings,
      })
      return [settingsRoute.addChildren([dataManagementRoute])]
    }),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    expect(await canvas.findByRole("heading", { name: "Settings" })).toBeInTheDocument()
    expect(
      await canvas.findByRole("heading", { name: "Data management", level: 2 }),
    ).toBeInTheDocument()
    expect(
      await canvas.findByRole("heading", { name: "Payment data export", level: 3 }),
    ).toBeInTheDocument()
  },
}

export const Account: Story = {
  decorators: [
    createStoryRouter("/settings/account", (root, Story) => {
      const settingsRoute = createRoute({
        getParentRoute: () => root,
        path: "/settings",
        component: Story,
      })
      const settingsAccountRoute = createRoute({
        getParentRoute: () => settingsRoute,
        path: "account",
        component: AccountSettings,
      })
      return [settingsRoute.addChildren([settingsAccountRoute])]
    }),
  ],
  parameters: {
    msw: {
      handlers: [
        ...createProfileHandlers(),
        ...createAccountDeletionHandlers({ preview: { response: { accepting_requests: false } } }),
      ],
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    expect(await canvas.findByRole("heading", { name: "Settings", level: 1 })).toBeInTheDocument()
    expect(await canvas.findByRole("heading", { name: "Account", level: 2 })).toBeInTheDocument()
  },
}

export const Appearance: Story = {
  decorators: [
    createStoryRouter("/settings/appearance", (root, Story) => {
      const settingsRoute = createRoute({
        getParentRoute: () => root,
        path: "/settings",
        component: Story,
      })

      const settingsAppearanceRoute = createRoute({
        getParentRoute: () => settingsRoute,
        path: "appearance",
        component: AppearanceSettings,
      })

      return [settingsRoute.addChildren([settingsAppearanceRoute])]
    }),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    expect(await canvas.findByRole("heading", { name: "Appearance" })).toBeInTheDocument()
  },
}

export const BookManagement: Story = {
  decorators: [
    createStoryRouter("/settings/book", (root, Story) => {
      const settingsRoute = createRoute({
        getParentRoute: () => root,
        path: "/settings",
        component: Story,
      })

      const settingsBookRoute = createRoute({
        getParentRoute: () => settingsRoute,
        path: "book",
        component: BookSettings,
      })

      return [settingsRoute.addChildren([settingsBookRoute])]
    }),
  ],
  parameters: {
    msw: {
      handlers: [
        ...createBookHandlers(),
        ...createMonthlyBudgetHandlers({
          list: { response: [monthlyBudgets[3]] },
        }),
        ...createCategorySettingsHandlers(),
      ],
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    expect(await canvas.findByRole("heading", { name: "Default Book" })).toBeInTheDocument()
  },
}

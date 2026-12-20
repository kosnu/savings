import { GearIcon, HomeIcon, ListBulletIcon } from "@radix-ui/react-icons"
import type { Meta, StoryObj } from "@storybook/react-vite"
import { AuthError } from "@supabase/supabase-js"
import { expect, fn, spyOn, userEvent, waitFor, within } from "storybook/test"

import { Separator } from "../../components/misc/Surface"
import { i18next } from "../../i18n"
import { getSupabaseClient } from "../../lib/supabase"
import { createStoryRouter } from "../../test/helpers/routerDecorator"
import { Sidebar } from "./Sidebar"
import { SidebarButton } from "./SidebarButton"

const meta: Meta<typeof Sidebar> = {
  title: "App/Sidebar",
  component: Sidebar,
  parameters: {
    layout: "fullscreen",
  },
  decorators: [createStoryRouter("/")],
  argTypes: {
    open: { control: "boolean" },
  },
  args: {
    onClose: fn(),
  },
}

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  args: {
    open: true,
    children: "Sidebar Content",
  },
}

export const Closed: Story = {
  args: {
    open: false,
    children: "Sidebar Content",
  },
}

const navigationLinks = (iconOnly = false) => (
  <>
    <SidebarButton
      to="/"
      ariaLabel="Home"
      label="Home"
      iconOnly={iconOnly}
      icon={<HomeIcon aria-hidden />}
    />
    <SidebarButton
      to="/payments"
      ariaLabel="Payments"
      label="Payments"
      iconOnly={iconOnly}
      icon={<ListBulletIcon aria-hidden />}
    />
    <Separator decorative />
    <SidebarButton
      to="/settings"
      ariaLabel="Settings"
      label="Settings"
      iconOnly={iconOnly}
      icon={<GearIcon aria-hidden />}
    />
  </>
)

export const Permanent: Story = {
  args: { open: true, permanent: true, children: navigationLinks() },
}

export const PermanentCollapsed: Story = {
  tags: ["browser-test", "dimension-test"],
  args: { open: false, permanent: true, children: navigationLinks(true) },
  play: async ({ canvas }) => {
    const sidebar = await canvas.findByRole("complementary")
    const navigation = within(sidebar).getByRole("navigation")
    const logo = within(sidebar).getByAltText("")
    const centerX = (element: Element) => {
      const { left, width } = element.getBoundingClientRect()
      expect(width).toBeGreaterThan(0)
      return left + width / 2
    }

    // 右端の境界線を除いたサイドバーの中央に、ロゴと各リンクのアイコンが並ぶ。
    const center = sidebar.getBoundingClientRect().left + sidebar.clientWidth / 2
    expect(centerX(logo)).toBeCloseTo(center)
    for (const name of ["Home", "Payments", "Settings"]) {
      const link = within(navigation).getByRole("link", { name })
      const icon = link.querySelector("svg")
      if (!icon) throw new Error(`${name} のアイコンがありません`)
      expect(centerX(link)).toBeCloseTo(center)
      expect(centerX(icon)).toBeCloseTo(center)
    }
  },
}

// 実際のナビゲーションの高さとviewport内の操作可能領域をブラウザで確認する。
export const ShortViewport: Story = {
  tags: ["browser-test", "dimension-test"],
  parameters: {
    viewport: {
      options: {
        short: { name: "Short viewport", styles: { width: "320px", height: "240px" } },
        mobile: { name: "Mobile", styles: { width: "320px", height: "568px" } },
        landscape: { name: "Landscape", styles: { width: "568px", height: "320px" } },
      },
    },
  },
  globals: { viewport: { value: "short" } },
  args: {
    open: true,
    children: navigationLinks(),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement.ownerDocument.body)
    const sidebar = await canvas.findByRole("dialog")
    const logout = await canvas.findByRole("button", { name: "Log out" })
    const bounds = logout.getBoundingClientRect()
    const sidebarBounds = sidebar.getBoundingClientRect()

    expect(bounds.height).toBeGreaterThan(0)
    expect(bounds.top).toBeGreaterThanOrEqual(sidebarBounds.top)
    expect(bounds.bottom).toBeLessThanOrEqual(sidebarBounds.bottom)
    expect(bounds.right).toBeLessThanOrEqual(window.innerWidth)
    expect(bounds.bottom).toBeLessThanOrEqual(window.innerHeight)
    expect(
      document.elementFromPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2),
    ).toBe(logout)

    const settings = await canvas.findByRole("link", { name: "Settings" })
    settings.scrollIntoView({ block: "nearest" })
    const settingsBounds = settings.getBoundingClientRect()
    expect(settingsBounds.top).toBeGreaterThanOrEqual(sidebarBounds.top)
    expect(settingsBounds.bottom).toBeLessThanOrEqual(logout.getBoundingClientRect().top)
    expect(
      document.elementFromPoint(
        settingsBounds.x + settingsBounds.width / 2,
        settingsBounds.y + settingsBounds.height / 2,
      ),
    ).toBe(settings)
  },
}

export const MobileViewport: Story = {
  ...ShortViewport,
  globals: { viewport: { value: "mobile" } },
}

export const LandscapeViewport: Story = {
  ...ShortViewport,
  globals: { viewport: { value: "landscape" } },
}

export const Logout: Story = {
  ...ShortViewport,
  tags: ["browser-test"],
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement.ownerDocument.body)
    await userEvent.click(await canvas.findByRole("button", { name: "Log out" }))
    await waitFor(async () => expect(args.onClose).toHaveBeenCalledTimes(1))
  },
}

export const LoggingOut: Story = {
  args: { open: true },
  beforeEach: () => {
    const signOut = spyOn(getSupabaseClient().auth, "signOut").mockImplementation(
      async () => new Promise(() => {}),
    )
    return () => signOut.mockRestore()
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement.ownerDocument.body)
    const logout = await canvas.findByRole("button", { name: i18next.t("auth.logout") })
    await userEvent.click(logout)
    await expect(logout).toBeDisabled()
  },
}

export const LogoutError: Story = {
  args: { open: true },
  beforeEach: () => {
    const signOut = spyOn(getSupabaseClient().auth, "signOut").mockResolvedValue({
      error: new AuthError("Failed to log out."),
    })
    return () => signOut.mockRestore()
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement.ownerDocument.body)
    const logout = await canvas.findByRole("button", { name: i18next.t("auth.logout") })
    await userEvent.click(logout)
    await expect(await canvas.findByRole("alert")).toHaveTextContent(i18next.t("auth.logoutFailed"))
  },
}

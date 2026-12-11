import type { Meta, StoryObj } from "@storybook/react-vite"
import { userEvent, within } from "storybook/test"

import { createStoryRouter, paymentsRouteBuilder } from "../../../test/helpers/routerDecorator"
import { MonthSelector } from "./MonthSelector"

const meta = {
  title: "Features/SummaryByMonth/MonthSelector",
  component: MonthSelector,
  tags: ["visual-test"],
  async afterEach({ tags }) {
    if (!import.meta.env.VITE_STORYBOOK_VISUAL_BROWSER || !tags.includes("visual-test")) return
    // 既存の基準画像が含む前月ボタンのホバー状態を明示する。
    const { page } = await import("vitest/browser")
    await page.getByRole("button", { name: "Previous month" }).hover()
  },
  parameters: {
    layout: "centered",
    mockingDate: new Date(2025, 4, 15),
  },
} satisfies Meta<typeof MonthSelector>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  decorators: [createStoryRouter("/payments?year=2025&month=6", paymentsRouteBuilder)],
}

export const Expanded: Story = {
  decorators: [createStoryRouter("/payments", paymentsRouteBuilder)],
  play: async ({ canvas }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "May 2025" }))
    await within(document.body).findByRole("dialog")
  },
}

import type { Preview } from "@storybook/react-vite"
import type {} from "vitest/browser"

import preview from "../.storybook/preview"
import { i18next } from "../src/i18n"

export default {
  ...preview,
  parameters: {
    ...preview.parameters,
    ...(import.meta.env.VITE_STORYBOOK_VISUAL_BROWSER && {
      mockingDate: new Date(2025, 5, 15, 12),
    }),
  },
  async beforeEach() {
    if (!import.meta.env.VITE_STORYBOOK_VISUAL_BROWSER) return
    localStorage.removeItem("desktopSidebarOpen")
    localStorage.removeItem("theme")
    await i18next.changeLanguage("en")
  },
  async afterEach({ id, tags }) {
    if (!import.meta.env.VITE_STORYBOOK_VISUAL_BROWSER || !tags.includes("visual-test")) return

    await document.fonts.ready
    // 無限アニメーションを取り除くと Skeleton の背景まで消える。同じフレームに固定して撮る。
    for (const animation of document.getAnimations()) {
      if (animation.effect?.getComputedTiming().endTime === Infinity) {
        animation.pause()
        animation.currentTime = 0
      } else {
        animation.finish()
      }
    }
    const { expect } = await import("vitest")
    const { page } = await import("vitest/browser")
    await expect(page).toMatchScreenshot(id, { screenshotOptions: { animations: "allow" } })
  },
} satisfies Preview

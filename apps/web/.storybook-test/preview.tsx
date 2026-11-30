import type { Preview } from "@storybook/react-vite"
import type {} from "vitest/browser"

import preview from "../.storybook/preview"

export default {
  ...preview,
  async afterEach({ tags, parameters, canvasElement }) {
    if (!tags.includes("visual-test") || !import.meta.env.VITE_STORYBOOK_VISUAL_BROWSER) return

    const { expect } = await import("vitest")
    const target: HTMLElement = await parameters.visualTarget(canvasElement)
    await document.fonts.ready
    await expect.element(target).toMatchScreenshot()
  },
} satisfies Preview

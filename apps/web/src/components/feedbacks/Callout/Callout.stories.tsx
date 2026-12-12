import type { Meta, StoryObj } from "@storybook/react-vite"

import { Callout } from "./Callout"

const meta = { title: "Components/Feedbacks/Callout", component: Callout } satisfies Meta<
  typeof Callout
>
export default meta

export const Default: StoryObj<typeof meta> = {
  args: { children: "Could not save changes. Please try again." },
}

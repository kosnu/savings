import type { Meta, StoryObj } from "@storybook/react-vite"
import { useState } from "react"
import { userEvent, within } from "storybook/test"

import { categories } from "../../../../test/data/categories"
import {
  CategoryOption,
  CategorySelect,
  ErrorCategoryOption,
  LoadingCategoryOption,
  NoneCategoryOption,
} from "./CategorySelect"

const categoryOptions = categories.map((category) => (
  <CategoryOption key={category.id} category={category} />
))

const meta = {
  title: "Features/Categories/Components/CategorySelect",
  component: CategorySelect,
  tags: ["visual-test"],
  args: { items: categories },
  subcomponents: { CategoryOption, NoneCategoryOption, LoadingCategoryOption },
  parameters: {
    layout: "centered",
  },
  render: (args) => {
    const [value, setValue] = useState<string | undefined>(args.value)
    const handleChange = (nextValue: string) => {
      setValue(nextValue)
      args.onChange?.(nextValue)
    }

    return (
      <CategorySelect {...args} value={value} onChange={handleChange}>
        {args.children}
      </CategorySelect>
    )
  },
} satisfies Meta<typeof CategorySelect>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  args: {
    children: categoryOptions,
  },
}

export const Filled: Story = {
  args: {
    children: categoryOptions,
    value: String(categories[1]?.id),
  },
}

export const Expanded: Story = {
  args: Default.args,
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("combobox"))
    await within(document.body).findByRole("option", { name: "Food" })
  },
}

export const Empty: Story = {
  // 空文字と未指定の表示は同一。値変換は CategorySelect.test.tsx が扱う。
  tags: ["!visual-test"],
  args: {
    children: categoryOptions,
    value: "",
  },
}

export const Loading: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("combobox"))
    await within(document.body).findByRole("option", { name: "Loading" })
  },
  args: {
    children: <LoadingCategoryOption />,
  },
}

export const ErrorState: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("combobox"))
    await within(document.body).findByRole("option", { name: "Error" })
  },
  args: {
    children: <ErrorCategoryOption />,
  },
}

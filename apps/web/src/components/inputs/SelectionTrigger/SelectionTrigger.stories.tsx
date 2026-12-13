import { Combobox } from "@base-ui/react/combobox"
import { Select } from "@base-ui/react/select"
import type { Meta, StoryObj } from "@storybook/react-vite"

import { TextField } from "../TextField"
import { SelectionTrigger } from "./SelectionTrigger"

const meta = {
  title: "Components/Inputs/SelectionTrigger",
  component: SelectionTrigger,
  parameters: { layout: "centered" },
} satisfies Meta<typeof SelectionTrigger>

export default meta
type Story = StoryObj<typeof meta>

const items = ["Food", "Transport"]

export const Default: Story = {
  args: { kind: "select", "aria-label": "Category", children: <Select.Value /> },
  render: (args) => (
    <Select.Root defaultValue="Food" modal={false}>
      <SelectionTrigger {...args} />
      <Select.Positioner>
        <Select.Popup>
          {items.map((item) => (
            <Select.Item key={item} value={item}>
              <Select.ItemText>{item}</Select.ItemText>
            </Select.Item>
          ))}
        </Select.Popup>
      </Select.Positioner>
    </Select.Root>
  ),
}

export const Disabled: Story = {
  args: Default.args,
  render: (args) => (
    <Select.Root disabled defaultValue="Food">
      <SelectionTrigger {...args} />
    </Select.Root>
  ),
}

function suggestions(disabled: boolean): Story {
  return {
    args: { kind: "combobox", "aria-label": "Toggle suggestions" },
    render: (args) => (
      <Combobox.Root disabled={disabled} items={items} modal={false}>
        <Combobox.InputGroup style={{ position: "relative" }}>
          <Combobox.Input aria-label="Note" render={<TextField size={args.size} />} />
          <SelectionTrigger {...args} />
        </Combobox.InputGroup>
        <Combobox.Portal>
          <Combobox.Positioner>
            <Combobox.Popup>
              <Combobox.List>
                {(item: string) => (
                  <Combobox.Item key={item} value={item}>
                    {item}
                  </Combobox.Item>
                )}
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>
    ),
  }
}

export const Suggestions = suggestions(false)
export const SuggestionsDisabled = suggestions(true)

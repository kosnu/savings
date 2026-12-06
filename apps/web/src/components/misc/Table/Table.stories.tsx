import type { Meta, StoryObj } from "@storybook/react-vite"

import { Table } from "./Table"

const meta = {
  title: "Components/Misc/Table",
  component: Table.Root,
  parameters: { layout: "centered" },
} satisfies Meta<typeof Table.Root>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  render: () => (
    <Table.Root aria-label="Payments">
      <Table.Header>
        <Table.Row>
          <Table.ColumnHeaderCell>Item</Table.ColumnHeaderCell>
          <Table.ColumnHeaderCell align="right">Amount</Table.ColumnHeaderCell>
        </Table.Row>
      </Table.Header>
      <Table.Body>
        <Table.Row>
          <Table.RowHeaderCell>Groceries</Table.RowHeaderCell>
          <Table.Cell align="right">¥1,200</Table.Cell>
        </Table.Row>
      </Table.Body>
    </Table.Root>
  ),
}

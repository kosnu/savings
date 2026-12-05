import type { Meta, StoryObj } from "@storybook/react-vite"
import { userEvent, within } from "storybook/test"

import { selectDate } from "../../../../test/helpers/selectDate"
import { createBookHandlers } from "../../../../test/msw/handlers/books"
import { createPaymentExportHandlers } from "../../../../test/msw/handlers/paymentExports"
import { ExportPayments } from "./ExportPayments"

function parameters(options?: Parameters<typeof createPaymentExportHandlers>[0]) {
  return { msw: { handlers: [...createBookHandlers(), ...createPaymentExportHandlers(options)] } }
}

const meta = {
  title: "Features/Payments/ExportPayments",
  component: ExportPayments,
  tags: ["visual-test"],
  parameters: { ...parameters(), mockingDate: new Date(2026, 9, 15) },
} satisfies Meta<typeof ExportPayments>

export default meta
type Story = StoryObj<typeof meta>

const submit: NonNullable<Story["play"]> = async ({ canvasElement }) => {
  const canvas = within(canvasElement)
  const body = within(canvasElement.ownerDocument.body)
  await selectDate(userEvent, body, canvas.getByLabelText(/Start date/), "2026-10-01")
  await selectDate(userEvent, body, canvas.getByLabelText(/End date/), "2026-10-31")
  await userEvent.click(canvas.getByRole("button", { name: "Download CSV" }))
}

function clearDownloadFocusForScreenshot(
  canvas: Parameters<NonNullable<Story["play"]>>[0]["canvas"],
) {
  if (!import.meta.env.VITE_STORYBOOK_VISUAL_BROWSER) return
  const button = canvas.getByRole("button", { name: "Download CSV" })
  if (button === button.ownerDocument.activeElement) button.blur()
}

export const Default: Story = {}
export const Pending: Story = {
  parameters: parameters({ durationOrMode: "infinite" }),
  play: submit,
}
export const Empty: Story = {
  parameters: parameters({ response: [] }),
  play: async (context) => {
    await submit(context)
    await context.canvas.findByText("No payments in this period.")
    clearDownloadFocusForScreenshot(context.canvas)
  },
}
const submitWithError: NonNullable<Story["play"]> = async (context) => {
  await submit(context)
  await context.canvas.findByRole("alert")
  clearDownloadFocusForScreenshot(context.canvas)
}
export const Failed: Story = { parameters: parameters({ error: true }), play: submitWithError }
export const OverLimit: Story = { parameters: parameters({ count: 10_001 }), play: submitWithError }
export const InvalidPeriod: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Download CSV" }))
  },
}

export const PeriodTooLong: Story = {
  parameters: { mockingDate: new Date(2024, 1, 15) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const body = within(canvasElement.ownerDocument.body)
    await selectDate(userEvent, body, canvas.getByLabelText(/Start date/), "2024-02-29")
    await selectDate(userEvent, body, canvas.getByLabelText(/End date/), "2025-03-01")
    await userEvent.click(canvas.getByRole("button", { name: "Download CSV" }))
  },
}

export const Calendar: Story = {
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("textbox", { name: /Start date/ }))
    await within(document.body).findByRole("grid")
  },
}

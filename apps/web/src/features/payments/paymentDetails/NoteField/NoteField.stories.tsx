/// <reference types="vitest/importMeta" />
/// <reference types="vitest/browser" />

import type { Meta, StoryObj } from "@storybook/react-vite"
import { QueryClientProvider } from "@tanstack/react-query"
import { expect, fn, userEvent, within } from "storybook/test"

import { i18next } from "../../../../i18n"
import { createQueryClient } from "../../../../lib/queryClient"
import { SnackbarProvider } from "../../../../providers/snackbar/SnackbarProvider"
import { ThemeProvider } from "../../../../providers/theme/ThemeProvider"
import { createPaymentHandlers } from "../../../../test/msw/handlers/payments"
import { NoteField } from "./NoteField"

const meta = {
  title: "Features/Payments/PaymentDetails/NoteField",
  component: NoteField,
  parameters: {
    msw: {
      handlers: createPaymentHandlers(),
    },
  },
  args: {
    bookId: 1,
    paymentId: 1,
    note: "コンビニ",
  },
  decorators: [
    (Story) => (
      <QueryClientProvider client={createQueryClient()}>
        <ThemeProvider>
          <SnackbarProvider>
            <Story />
          </SnackbarProvider>
        </ThemeProvider>
      </QueryClientProvider>
    ),
  ],
} satisfies Meta<typeof NoteField>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  args: {
    onEditStart: fn(),
    onEditEnd: fn(),
  },
}

export const EmptyNote: Story = {
  args: {
    note: "",
    onEditStart: fn(),
    onEditEnd: fn(),
  },
}

export const Saving: Story = {
  args: { onEditStart: fn(), onEditEnd: fn() },
  parameters: {
    msw: { handlers: createPaymentHandlers({ update: { durationOrMode: "infinite" } }) },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    await userEvent.click(canvas.getByRole("button", { name: /edit note/i }))
    const input = canvas.getByRole("textbox", { name: /note/i })
    await userEvent.clear(input)
    await userEvent.type(input, "Updated note")
    await userEvent.click(canvas.getByRole("button", { name: /save note/i }))
    await expect(canvas.getByRole("textbox", { name: /note/i })).toBeDisabled()
  },
}

export const SaveError: Story = {
  args: { onEditStart: fn(), onEditEnd: fn() },
  parameters: { msw: { handlers: createPaymentHandlers({ update: { error: true } }) } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const body = within(document.body)
    await userEvent.click(canvas.getByRole("button", { name: /edit note/i }))
    const input = canvas.getByRole("textbox", { name: /note/i })
    await userEvent.clear(input)
    await userEvent.type(input, "Updated note")
    await userEvent.click(canvas.getByRole("button", { name: /save note/i }))
    await expect(
      await body.findByText("Failed to update note.", { selector: "span" }),
    ).toBeVisible()
  },
}

function noteEditorLayout(width: number, height: number): Story {
  const longNote = "長いメモの表示確認ABCDEFGHIJKLMNOPQRSTUVWXYZ"
  return {
    args: { ...Default.args, note: longNote },
    parameters: {
      viewport: {
        options: {
          editor: { name: "Note editor", styles: { width: `${width}px`, height: `${height}px` } },
        },
      },
    },
    globals: { viewport: { value: "editor" } },
    play: async ({ canvasElement }) => {
      const canvas = within(canvasElement)
      const editNote = canvas.getByRole("button", { name: /edit note/i })
      expect(within(editNote).getByText(longNote)).toBeVisible()
      await userEvent.click(editNote)
      const note = canvas.getByRole("textbox", { name: "Note" })
      const save = canvas.getByRole("button", { name: /save note/i })
      expect(note).toHaveFocus()
      if (width < 768) {
        const cancel = canvas.getByRole("button", { name: "Cancel" })
        await userEvent.clear(note)
        await userEvent.click(cancel)
      } else {
        await userEvent.tab()
        expect(save).toHaveFocus()
        await userEvent.keyboard("{Escape}")
      }
      expect(canvas.getByText(longNote)).toBeVisible()
      await userEvent.click(canvas.getByRole("button", { name: /edit note/i }))
      const reopened = canvas.getByRole("textbox", { name: "Note" })
      expect(reopened).toHaveValue(longNote)
    },
  }
}

export const NarrowEditor: Story = {
  ...noteEditorLayout(320, 568),
  tags: ["browser-test"],
}
export const NarrowLongNote: Story = {
  ...NarrowEditor,
  tags: ["browser-test"],
  play: async ({ canvasElement }) => {
    const note = await within(canvasElement).findByRole("button", {
      name: i18next.t("payments.details.editNote"),
    })
    if (import.meta.vitest) {
      await import.meta.vitest.expect(note).toMatchScreenshot()
    }
  },
}

export const MobileEditor: Story = {
  ...noteEditorLayout(390, 844),
  tags: ["browser-test"],
}
export const DesktopEditor: Story = {
  ...noteEditorLayout(1280, 900),
  tags: ["browser-test"],
}

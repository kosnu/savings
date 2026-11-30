import type { Meta, StoryObj } from "@storybook/react-vite"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { expect, fn, userEvent, within } from "storybook/test"

import { createQueryClient } from "../../../../lib/queryClient"
import { SnackbarProvider } from "../../../../providers/snackbar/SnackbarProvider"
import { ThemeProvider } from "../../../../providers/theme/ThemeProvider"
import { payments } from "../../../../test/data/payments"
import { categoryHandlers } from "../../../../test/msw/handlers/categories"
import { createPaymentHandlers } from "../../../../test/msw/handlers/payments"
import { mapPaymentToRow } from "../../../../test/utils/mapPaymentToRow"
import { PaymentDetailsOverlay } from "./PaymentDetailsOverlay"

const paymentId = mapPaymentToRow(payments[0]).id

const meta = {
  title: "Features/Payments/PaymentDetails/PaymentDetailsOverlay",
  component: PaymentDetailsOverlay,
  parameters: {
    layout: "centered",
  },
  args: {
    bookId: 1,
    open: true,
    onOpenChange: fn(),
    onDelete: fn(),
    paymentId,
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
} satisfies Meta<typeof PaymentDetailsOverlay>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  parameters: {
    msw: {
      handlers: [...createPaymentHandlers(), ...categoryHandlers],
    },
  },
}

export const EmptyNote: Story = {
  parameters: {
    msw: {
      handlers: [
        ...createPaymentHandlers({
          initialRows: [
            mapPaymentToRow({
              ...payments[0],
              note: "",
            }),
            ...payments.slice(1).map(mapPaymentToRow),
          ],
        }),
        ...categoryHandlers,
      ],
    },
  },
}

export const Loading: Story = {
  parameters: {
    msw: {
      handlers: [
        ...createPaymentHandlers({
          get: { durationOrMode: "infinite" },
        }),
        ...categoryHandlers,
      ],
    },
  },
}

export const MissingPayment: Story = {
  args: {
    paymentId: 9999,
  },
  parameters: {
    msw: {
      handlers: [...createPaymentHandlers(), ...categoryHandlers],
    },
  },
}

export const FetchError: Story = {
  decorators: [
    (Story) => {
      const queryClient = new QueryClient({
        defaultOptions: {
          queries: {
            retry: false,
          },
        },
      })

      return (
        <QueryClientProvider client={queryClient}>
          <ThemeProvider>
            <SnackbarProvider>
              <Story />
            </SnackbarProvider>
          </ThemeProvider>
        </QueryClientProvider>
      )
    },
  ],
  parameters: {
    msw: {
      handlers: [
        ...createPaymentHandlers({
          get: { error: true },
        }),
        ...categoryHandlers,
      ],
    },
  },
}

export const SavedEdits: Story = {
  tags: ["browser-test"],
  beforeEach: ({ msw }) => {
    msw.use(
      ...createPaymentHandlers({ update: { persistFor: { id: paymentId, book_id: 1 } } }),
      ...categoryHandlers,
    )
  },
  parameters: {
    viewport: {
      options: { desktop: { name: "Desktop", styles: { width: "1280px", height: "900px" } } },
    },
  },
  globals: { viewport: { value: "desktop" } },
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body)
    const dialog = await body.findByRole("dialog", { name: /payment details/i })
    const details = within(dialog)
    await userEvent.click(await details.findByRole("button", { name: /edit note/i }))
    const note = details.getByRole("textbox", { name: "Note" })
    await userEvent.clear(note)
    await userEvent.type(note, "Updated note")
    await userEvent.click(details.getByRole("button", { name: /save note/i }))
    await expect(details.findByText("Updated note")).resolves.toBeVisible()

    await userEvent.click(details.getByRole("button", { name: /edit amount/i }))
    const amount = details.getByRole("textbox", { name: /amount/i })
    await userEvent.clear(amount)
    await userEvent.type(amount, "4200")
    await userEvent.click(details.getByRole("button", { name: /save amount/i }))
    await expect(details.findByText("¥4,200")).resolves.toBeVisible()
  },
}

export const DesktopDialog: Story = {
  ...Default,
  tags: ["browser-test"],
  parameters: { ...Default.parameters, ...SavedEdits.parameters },
  globals: SavedEdits.globals,
  play: async ({ canvasElement }) => {
    const dialog = await within(canvasElement.ownerDocument.body).findByRole("dialog", {
      name: /payment details/i,
    })
    await Promise.all(dialog.getAnimations().map(async (animation) => animation.finished))
    expect(dialog.getBoundingClientRect().width).toBeLessThan(window.innerWidth)
  },
}

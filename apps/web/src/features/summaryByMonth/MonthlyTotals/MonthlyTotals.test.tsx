import { composeStories } from "@storybook/react-vite"
import { delay, HttpResponse, http } from "msw"
import { afterEach, describe, expect, test, vi } from "vite-plus/test"
import { z } from "zod"

import usage from "../../../../../../docs/harness/contracts/monthly-budget/usage.json"
import { monthlyBudgets } from "../../../test/data/monthlyBudgets"
import { payments } from "../../../test/data/payments"
import { createMonthlyBudgetHandlers } from "../../../test/msw/handlers/monthlyBudgets"
import { createPaymentHandlers } from "../../../test/msw/handlers/payments"
import { server } from "../../../test/msw/server"
import { render, screen, waitFor } from "../../../test/test-utils"
import { mapPaymentToRow } from "../../../test/utils/mapPaymentToRow"
import * as stories from "./MonthlyTotals.stories"

const yen = z.int().nonnegative()
const usageCases = z
  .array(
    z.strictObject({
      name: z.string().min(1),
      given: z.strictObject({ budget: z.union([yen, z.enum(["unset", "none"])]), spentYen: yen }),
      then: z.union([
        z.strictObject({ label: z.enum(["unset", "none"]), differenceYen: z.null() }),
        z.strictObject({ label: z.enum(["remaining", "over"]), differenceYen: yen }),
      ]),
    }),
  )
  .nonempty()
  .parse(usage.examples)

const { Default } = composeStories(stories)

function renderStory() {
  return render(<Default />)
}

describe("MonthlyTotals", () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  test("月の予算、支払い額と予算額、バー、残額の順に表示する", async () => {
    server.resetHandlers(
      ...createPaymentHandlers({
        getMonthlyTotalAmount: { response: 10000 },
      }),
      ...createMonthlyBudgetHandlers({
        get: { response: { ...monthlyBudgets[2], amount: 30000 } },
      }),
    )
    renderStory()

    expect(await screen.findByLabelText("Total spending")).toBeInTheDocument()
    const budget = await screen.findByText("¥30,000")
    const spent = screen.getByText("¥10,000")
    const heading = screen.getByText("Monthly budget")
    const difference = await screen.findByText("¥20,000 left")
    const progress = await screen.findByRole("progressbar", {
      name: "Monthly total budget progress",
    })
    expect(heading.compareDocumentPosition(spent) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(spent.compareDocumentPosition(budget) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(spent.parentElement).toHaveTextContent("¥10,000/¥30,000")
    expect(budget.compareDocumentPosition(progress) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(
      progress.compareDocumentPosition(difference) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })

  test.each(usageCases)("$name", async ({ given, then }) => {
    const response =
      typeof given.budget === "number"
        ? { ...monthlyBudgets[2], amount: given.budget }
        : { status: given.budget, monthly_budget: null }

    server.resetHandlers(
      ...createPaymentHandlers({ getMonthlyTotalAmount: { response: given.spentYen } }),
      ...createMonthlyBudgetHandlers({ get: { response } }),
    )
    renderStory()

    const spent = `¥${given.spentYen.toLocaleString("en-US")}`
    if (then.differenceYen === null) {
      // 支出だけが先に表示されるため、予算の取得完了を示す文言を待つ。
      const label = then.label === "unset" ? "Not set" : "No budget"
      expect(await screen.findByText(label)).toBeInTheDocument()
      expect(screen.getByText(spent)).toBeInTheDocument()
      expect(screen.queryByRole("progressbar")).not.toBeInTheDocument()
      expect(screen.queryByText(/left|over|Failed/)).not.toBeInTheDocument()
      return
    }

    const label = then.label === "remaining" ? "left" : "over"
    const difference = `¥${then.differenceYen.toLocaleString("en-US")} ${label}`
    expect(await screen.findByText(difference)).toBeInTheDocument()
    expect(screen.getAllByText(spent)[0]).toBeVisible()
    const progress = screen.getByRole("progressbar", { name: "Monthly total budget progress" })
    const budget = `¥${given.budget.toLocaleString("en-US")}`
    expect(progress).toHaveAttribute(
      "aria-valuetext",
      `Spent ${spent} of ${budget}. ${difference}.`,
    )
  })

  test("月予算の取得に失敗した場合は支出合計を残してエラーを表示する", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    server.resetHandlers(
      ...createPaymentHandlers({
        getMonthlyTotalAmount: { response: 10000 },
      }),
      ...createMonthlyBudgetHandlers({
        get: { error: true },
      }),
    )
    renderStory()

    expect(await screen.findByText("¥10,000")).toBeInTheDocument()
    expect(await screen.findByText("Failed")).toBeInTheDocument()
  })

  test("支出合計の取得を待たずに月予算の取得を開始する", async () => {
    let totalExpendituresStarted = false
    let monthlyBudgetStarted = false

    server.resetHandlers(
      http.post("*/rest/v1/rpc/get_monthly_total_amount", async () => {
        totalExpendituresStarted = true
        await delay("infinite")

        return HttpResponse.json(10000)
      }),
      http.post("*/rest/v1/rpc/get_effective_monthly_budget", () => {
        monthlyBudgetStarted = true

        return HttpResponse.json(null)
      }),
    )
    renderStory()

    await waitFor(() => {
      expect(totalExpendituresStarted).toBe(true)
      expect(monthlyBudgetStarted).toBe(true)
    })
  })

  test("月次合計は現在のbookに属する支払いのみで計算する", async () => {
    server.resetHandlers(
      ...createPaymentHandlers({
        initialRows: [
          mapPaymentToRow(payments[0]),
          {
            ...mapPaymentToRow(payments[1]),
            book_id: 2,
          },
        ],
      }),
      ...createMonthlyBudgetHandlers({
        get: { response: { ...monthlyBudgets[2], amount: 30000 } },
      }),
    )
    renderStory()

    expect(await screen.findByText("¥1,000")).toBeInTheDocument()
  })
})

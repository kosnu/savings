import { composeStories } from "@storybook/react-vite"
import { afterEach, describe, expect, test, vi } from "vite-plus/test"

import { monthlyBudgets } from "../../../../test/data/monthlyBudgets"
import { createMonthlyBudgetHandlers } from "../../../../test/msw/handlers/monthlyBudgets"
import { server } from "../../../../test/msw/server"
import { render, screen } from "../../../../test/test-utils"
import * as stories from "./MonthlyBudgetUsage.stories"

const { BudgetLoading, FetchError, Loading, NoBudget, Over, Remaining } = composeStories(stories)
const monthlyBudget = { ...monthlyBudgets[2], amount: 30000 }

function expectAccentColor(element: Element, color: string) {
  expect(element.closest("[data-accent-color]")).toHaveAttribute("data-accent-color", color)
}

describe("MonthlyBudgetUsage", () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  test("月予算に対する残額を表示する", async () => {
    server.resetHandlers(
      ...createMonthlyBudgetHandlers({
        get: { response: monthlyBudget },
      }),
    )
    render(<Remaining />)

    expect(await screen.findByText("¥20,000 left")).toBeInTheDocument()
    expect(
      await screen.findByRole("progressbar", { name: "Monthly total budget progress" }),
    ).toHaveAttribute("aria-valuetext", "Spent ¥10,000 of ¥30,000. ¥20,000 left.")
  })

  test("月予算を超えたら超過額を表示する", async () => {
    server.resetHandlers(
      ...createMonthlyBudgetHandlers({
        get: { response: monthlyBudget },
      }),
    )
    render(<Over />)

    expectAccentColor(await screen.findByText("¥15,000 over"), "yellow")
    const progress = await screen.findByRole("progressbar", {
      name: "Monthly total budget progress",
    })
    expect(progress).toHaveAttribute("aria-valuenow", "30000")
    expect(progress).toHaveAttribute("aria-valuemax", "30000")
    expect(progress).toHaveAttribute("aria-valuetext", "Spent ¥45,000 of ¥30,000. ¥15,000 over.")
  })

  test("月予算が未設定の場合は差額の代わりに未設定と表示する", async () => {
    server.resetHandlers(
      ...createMonthlyBudgetHandlers({
        get: { response: null },
      }),
    )
    render(<NoBudget />)

    expect(await screen.findByText("Not set")).toBeInTheDocument()
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument()
  })

  test("予算なし状態の場合は差額の代わりに予算なしと表示する", async () => {
    server.resetHandlers(
      ...createMonthlyBudgetHandlers({
        get: { response: { status: "none", monthly_budget: null } },
      }),
    )
    render(<NoBudget />)

    expect(await screen.findByText("No budget")).toBeInTheDocument()
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument()
  })

  test("0円予算は予算ありとして超過額を表示する", async () => {
    server.resetHandlers(
      ...createMonthlyBudgetHandlers({
        get: { response: { ...monthlyBudget, amount: 0 } },
      }),
    )
    render(<Remaining />)

    expect(await screen.findByText("¥10,000 over")).toBeInTheDocument()
    const progress = await screen.findByRole("progressbar", {
      name: "Monthly total budget progress",
    })
    expect(progress).toHaveAttribute("aria-valuenow", progress.getAttribute("aria-valuemax"))
    expect(progress).toHaveAttribute("aria-valuetext", "Spent ¥10,000 of ¥0. ¥10,000 over.")
  })

  test("0円予算で支出も0円なら進捗は空のまま残額を読み上げる", async () => {
    server.resetHandlers(
      ...createMonthlyBudgetHandlers({ get: { response: { ...monthlyBudget, amount: 0 } } }),
    )
    render(<Remaining totalExpenditures={0} />)

    const progress = await screen.findByRole("progressbar", {
      name: "Monthly total budget progress",
    })
    expect(progress).toHaveAttribute("aria-valuenow", "0")
    expect(Number(progress.getAttribute("aria-valuemax"))).toBeGreaterThan(0)
    expect(progress).toHaveAttribute("aria-valuetext", "Spent ¥0 of ¥0. ¥0 left.")
  })

  test("月予算の取得に失敗した場合はエラー状態を表示する", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    server.resetHandlers(
      ...createMonthlyBudgetHandlers({
        get: { error: true },
      }),
    )
    render(<FetchError />)

    const failedStatus = await screen.findByRole("status")

    expect(failedStatus).toHaveTextContent("Failed")
    expectAccentColor(failedStatus, "red")
  })

  test("予算だけ取得中なら支出は表示し、進捗と残額を確定値として示さない", async () => {
    server.resetHandlers(...createMonthlyBudgetHandlers({ get: { durationOrMode: "infinite" } }))
    render(<BudgetLoading />)

    expect(await screen.findByText("¥10,000")).toBeVisible()
    expect(screen.getByTestId("budget-difference-skeleton")).toHaveAttribute("aria-hidden", "true")
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument()
    expect(screen.queryByText("Not set")).not.toBeInTheDocument()
  })

  test("読み込み中はスケルトンを表示する", async () => {
    server.resetHandlers(
      ...createMonthlyBudgetHandlers({
        get: { response: monthlyBudget },
      }),
    )
    render(<Loading />)

    expect(await screen.findByTestId("budget-difference-skeleton")).toBeInTheDocument()
  })
})

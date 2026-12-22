import { composeStories } from "@storybook/react-vite"
import { HttpResponse, http } from "msw"
import type { ReactElement } from "react"
import { fn } from "storybook/test"
import { beforeEach, describe, expect, test } from "vite-plus/test"

import settings from "../../../../../../../docs/harness/contracts/categories/settings.json"
import { createCategorySettingsHandlers } from "../../../../test/msw/handlers/categorySettings"
import { server } from "../../../../test/msw/server"
import { act, render, screen, waitFor, within } from "../../../../test/test-utils"
import { createDeferred } from "../../../../test/utils/createDeferred"
import { POSTGRES_UNIQUE_VIOLATION_CODE } from "../../../../utils/postgresError"
import * as stories from "./CreateCategoryForm.stories"

const { Default } = composeStories(stories)
const CREATE_CATEGORY_WITH_PIN_URL = "*/rest/v1/rpc/create_category_with_pin_and_budget"

async function renderStory(story: ReactElement) {
  return await act(async () => {
    return render(story)
  })
}

describe("CreateCategoryForm", () => {
  beforeEach(() => {
    server.resetHandlers(...createCategorySettingsHandlers())
  })

  test("カテゴリ名入力欄を表示する", async () => {
    await renderStory(<Default />)

    expect(screen.getByRole("textbox", { name: /Name/ })).toBeInTheDocument()
    expect(screen.getByRole("checkbox", { name: "Pin category" })).not.toBeChecked()
    expect(screen.getByRole("textbox", { name: "Budget" })).toBeInTheDocument()
    expect(screen.getByText("Leave blank for no category budget.")).toBeInTheDocument()
  })

  test("未入力で送信するとカテゴリ名のvalidation errorを表示する", async () => {
    const { user } = await renderStory(<Default />)

    await user.click(screen.getByRole("button", { name: "Create" }))

    expect(await screen.findByText("Category name cannot be empty")).toBeInTheDocument()
    expect(screen.getByRole("textbox", { name: /Name/ })).toHaveAttribute("aria-invalid", "true")
  })

  test("20文字超過のカテゴリ名は保存前にvalidation errorを表示する", async () => {
    const { user } = await renderStory(<Default />)

    await user.type(screen.getByRole("textbox", { name: /Name/ }), "a".repeat(21))
    await user.click(screen.getByRole("button", { name: "Create" }))

    expect(
      await screen.findByText("Category name must be 20 characters or less"),
    ).toBeInTheDocument()
  })

  test("有効なカテゴリ名で作成に成功するとonSuccessを呼ぶ", async () => {
    const onSuccess = fn()
    const { user } = await renderStory(<Default onSuccess={onSuccess} />)

    await user.type(screen.getByRole("textbox", { name: /Name/ }), "Groceries")
    await user.click(screen.getByRole("button", { name: "Create" }))

    await waitFor(() => {
      expect(onSuccess).toHaveBeenCalledTimes(1)
    })
  })

  test("絵文字を選び、カテゴリ名とは別に同じ作成リクエストで送る", async () => {
    let body: unknown
    server.use(
      http.post(CREATE_CATEGORY_WITH_PIN_URL, async ({ request }) => {
        body = await request.json()
        return HttpResponse.json(999)
      }),
    )
    const { user } = await renderStory(<Default />)
    const emoji = screen.getByRole("combobox", { name: "Emoji" })
    expect(emoji).toHaveTextContent("None")
    await user.type(screen.getByRole("textbox", { name: "Name" }), "交通費")
    await user.click(emoji)
    await user.click(await screen.findByRole("option", { name: "🚃" }))
    expect(emoji).toHaveTextContent("🚃")
    expect(emoji).toHaveFocus()
    await user.click(screen.getByRole("button", { name: "Create" }))

    await waitFor(() => expect(body).toMatchObject({ p_category_name: "交通費", p_emoji: "🚃" }))
    await waitFor(() => expect(emoji).toHaveTextContent("None"))
  })

  test("絵文字の候補を選ばず閉じても選択値を維持し、再度開ける", async () => {
    const { user } = await renderStory(<Default />)
    const emoji = screen.getByRole("combobox", { name: "Emoji" })
    const name = screen.getByRole("textbox", { name: "Name" })
    await user.click(emoji)
    await user.click(await screen.findByRole("option", { name: "🍽️" }))
    await user.click(emoji)
    await screen.findByRole("listbox")
    await user.keyboard("{Escape}")
    await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument())
    expect(emoji).toHaveFocus()
    expect(emoji).toHaveTextContent("🍽️")

    await user.click(emoji)
    await screen.findByRole("listbox")
    await user.click(emoji)
    await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument())
    expect(emoji).toHaveFocus()
    expect(emoji).toHaveTextContent("🍽️")

    await user.click(emoji)
    await screen.findByRole("listbox")
    await user.click(name)
    await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument())
    expect(name).toHaveFocus()
    expect(emoji).toHaveTextContent("🍽️")
  })

  test.each(settings.create)("$name", async ({ given, then }) => {
    const onSuccess = fn()
    let requestBody: Record<string, unknown> | undefined

    server.resetHandlers(
      http.post(CREATE_CATEGORY_WITH_PIN_URL, async ({ request }) => {
        requestBody = (await request.json()) as Record<string, unknown>
        return HttpResponse.json(999)
      }),
    )

    const { user } = await renderStory(<Default onSuccess={onSuccess} />)

    await user.type(screen.getByRole("textbox", { name: /Name/ }), given.categoryName)
    if (given.budgetInput !== "") {
      await user.type(screen.getByRole("textbox", { name: "Budget" }), given.budgetInput)
    }
    if (given.pin) {
      await user.click(screen.getByRole("checkbox", { name: "Pin category" }))
    }
    await user.click(screen.getByRole("button", { name: "Create" }))

    await waitFor(() => {
      expect(onSuccess).toHaveBeenCalledTimes(1)
    })
    expect(requestBody).toEqual({
      p_budget_amount: then.budgetYen,
      p_category_name: then.categoryName,
      p_effective_month: expect.any(String),
      p_pinned: then.pinned,
    })
  })

  test("作成中は作成ボタンをローディング表示し操作ボタンを無効化する", async () => {
    const categoryCreated = createDeferred()

    server.resetHandlers(
      http.post(CREATE_CATEGORY_WITH_PIN_URL, async () => {
        await categoryCreated.promise
        return HttpResponse.json(999)
      }),
    )

    const { user } = await renderStory(<Default />)

    await user.type(screen.getByRole("textbox", { name: /Name/ }), "Groceries")
    await user.click(screen.getByRole("button", { name: "Create" }))

    const createButton = await screen.findByRole("button", { name: /create/i })
    expect(await within(createButton).findByLabelText("loading-spinner")).toBeInTheDocument()
    expect(createButton).toBeDisabled()
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled()
    expect(screen.getByRole("textbox", { name: /Name/ })).toBeDisabled()
    expect(screen.getByRole("combobox", { name: "Emoji" })).toBeDisabled()
    expect(screen.getByRole("textbox", { name: "Budget" })).toBeDisabled()
    expect(screen.getByRole("checkbox", { name: "Pin category" })).toHaveAttribute(
      "aria-disabled",
      "true",
    )

    await act(async () => {
      categoryCreated.resolve()
    })

    await waitFor(() => {
      expect(within(createButton).queryByLabelText("loading-spinner")).not.toBeInTheDocument()
    })
  })

  test("カテゴリ名重複時は保存エラーを表示してonSuccessを呼ばない", async () => {
    const onSuccess = fn()

    server.resetHandlers(
      ...createCategorySettingsHandlers({
        create: {
          error: true,
          errorResponse: {
            code: POSTGRES_UNIQUE_VIOLATION_CODE,
            message: "duplicate key value violates unique constraint",
          },
        },
      }),
    )

    const { user } = await renderStory(<Default onSuccess={onSuccess} />)

    await user.type(screen.getByRole("textbox", { name: /Name/ }), "Food")
    await user.click(screen.getByRole("button", { name: "Create" }))

    expect(await screen.findByText("A category with this name already exists.")).toBeInTheDocument()
    expect(onSuccess).not.toHaveBeenCalled()
  })

  test("作成失敗時は汎用エラーを表示してonSuccessを呼ばない", async () => {
    const onSuccess = fn()

    server.resetHandlers(
      ...createCategorySettingsHandlers({
        create: {
          error: true,
        },
      }),
    )

    const { user } = await renderStory(<Default onSuccess={onSuccess} />)

    await user.type(screen.getByRole("textbox", { name: /Name/ }), "Groceries")
    await user.click(screen.getByRole("button", { name: "Create" }))

    expect(await screen.findByText("Failed to create category.")).toBeInTheDocument()
    expect(onSuccess).not.toHaveBeenCalled()
  })

  test.each(settings.pinLimit)("$name", async ({ given, then }) => {
    const onSuccess = fn()
    let requestCount = 0

    server.resetHandlers(
      http.post(CREATE_CATEGORY_WITH_PIN_URL, () => {
        requestCount += 1
        return HttpResponse.json(999)
      }),
    )

    const { user } = await renderStory(
      <Default currentPinnedCount={given.pinnedCount} onSuccess={onSuccess} />,
    )

    await user.type(screen.getByRole("textbox", { name: /Name/ }), "Groceries")
    await user.click(screen.getByRole("checkbox", { name: "Pin category" }))
    await user.click(screen.getByRole("button", { name: "Create" }))

    expect(await screen.findByText(then.message)).toBeInTheDocument()
    expect(screen.queryByText("Failed to create category.")).not.toBeInTheDocument()
    expect(requestCount).toBe(then.saveRequests)
    expect(onSuccess).not.toHaveBeenCalled()
  })
})

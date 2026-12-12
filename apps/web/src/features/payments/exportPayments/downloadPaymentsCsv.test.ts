import { describe, expect, it } from "vite-plus/test"

import csvExamples from "../../../../../../docs/harness/contracts/export/csv.json"
import { exportPayment } from "../../../test/msw/handlers/paymentExports"
import { createPaymentsCsv } from "./downloadPaymentsCsv"

describe("支払いCSV", () => {
  it.each(csvExamples.examples)("$name", ({ given, then }) => {
    const category = given.category === null ? null : { id: 2, book_id: 1, name: given.category }
    const csv = createPaymentsCsv([
      {
        ...exportPayment,
        date: given.date,
        amount: given.amount,
        note: given.note,
        category_id: category?.id ?? null,
        category,
      },
    ])
    expect(csv).toBe(`\uFEFF"支払日","金額","カテゴリ名","メモ"\r\n${then.row}\r\n`)
  })

  it.each(["=1+1", "+1+1", "-1+1", "@SUM(1)", "  =1+1", "\tメモ", "\r=1", "\n=1"])(
    "数式として評価され得る文字列 %j をカテゴリとメモでテキスト化する",
    (value) => {
      const csv = createPaymentsCsv([
        {
          ...exportPayment,
          note: value,
          category_id: 2,
          category: { id: 2, book_id: 1, name: value },
        },
      ])
      expect(csv).toContain(`"'${value}","'${value}"`)
    },
  )
})

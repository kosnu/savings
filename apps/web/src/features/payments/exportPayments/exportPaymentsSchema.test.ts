import { describe, expect, it } from "vite-plus/test"

import periods from "../../../../../../docs/harness/contracts/export/period.json"
import { exportPaymentsSchema } from "./exportPaymentsSchema"

describe("CSV出力期間", () => {
  it.each(periods.examples)("$name", ({ given, then }) => {
    expect(exportPaymentsSchema.safeParse(given).success).toBe(then.accepted)
  })
})

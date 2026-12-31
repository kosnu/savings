// 認証情報、URL、入力、明細、利用者ID、エラー本文を渡さず固定の分類だけを記録する。
export function reportFailure(stage: "request" | "rate_limit" | "household" | "payment") {
  const message = JSON.stringify({ event: "mcp_failure", stage })
  if (stage === "rate_limit") console.warn(message)
  else console.error(message)
}

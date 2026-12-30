import { execFileSync } from "node:child_process"
import { pathToFileURL } from "node:url"

export function publishPreviewStatus(env = process.env, run = execFileSync) {
  const { DEPLOYED_SHA, PREVIEW_URL, DESCRIPTION, COMPLETED_AT, PR_NUMBER, GITHUB_REPOSITORY } = env
  const app = env.PREVIEW_APP ?? "web"
  if (
    !["web", "mcp"].includes(app) ||
    !/^[a-f0-9]{40}$/u.test(DEPLOYED_SHA ?? "") ||
    !/^[1-9][0-9]*$/u.test(PR_NUMBER ?? "") ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u.test(COMPLETED_AT ?? "") ||
    !/^[\w.-]+\/[\w.-]+$/u.test(GITHUB_REPOSITORY ?? "") ||
    !PREVIEW_URL
  ) {
    throw new Error("検証済み配信の PR、SHA、URL、確認時刻が必要です。")
  }
  const context = `Dev ${app === "mcp" ? "MCP " : ""}Preview URL / PR #${PR_NUMBER}`
  const latest = run(
    "gh",
    [
      "api",
      `repos/${GITHUB_REPOSITORY}/commits/${DEPLOYED_SHA}/status?per_page=100`,
      "--jq",
      `.statuses[] | select(.context == "${context}") | .description`,
    ],
    { env, encoding: "utf8" },
  ).trim()
  // 古い配信の通知jobだけを再試行しても、新しい成功結果を上書きしない。
  if (latest.slice(0, 24) > COMPLETED_AT) {
    console.log("A newer successful deployment is already linked.")
    return
  }
  run(
    "gh",
    [
      "api",
      "--method",
      "POST",
      `repos/${GITHUB_REPOSITORY}/statuses/${DEPLOYED_SHA}`,
      "-f",
      "state=success",
      "-f",
      `context=${context}`,
      "-f",
      `description=${DESCRIPTION}`,
      "-f",
      `target_url=${PREVIEW_URL}`,
    ],
    { env, stdio: "inherit" },
  )
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  publishPreviewStatus()
}

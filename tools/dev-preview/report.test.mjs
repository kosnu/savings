import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

import { authorize, deploymentRequest } from "./authorize.mjs"
import { prPreviewName } from "./preview.mjs"
import { deploymentReport } from "./report.mjs"

const env = {
  PREVIEW_BRANCH: "issue-1918/preview-check-link",
  DEPLOYED_SHA: "a".repeat(40),
  PR_NUMBER: "1918",
  GITHUB_REPOSITORY: "kosnu/savings",
  GITHUB_RUN_ID: "123456",
  GITHUB_RUN_NUMBER: "42",
  GITHUB_RUN_ATTEMPT: "1",
}
const deployment = {
  type: "preview",
  preview_name: prPreviewName(env.PR_NUMBER),
  preview_urls: ["https://preview-burneto-dev.example.workers.dev"],
  deployment_id: "deployment-one",
}

// 合成の配信結果から通知を生成する。実配信や検証済みSHAの由来は確認しない。
test("入力された配信結果からリンクと PR・branch・SHA・deployment・run/attempt を生成する", () => {
  const completedAt = "2026-10-12T19:00:00.000Z"
  const report = deploymentReport(deployment, env, completedAt)
  assert.equal(report.url, `${deployment.preview_urls[0]}/`)
  assert.equal(
    report.description,
    `${completedAt} | PR #1918 | run 42.1 | issue-1918/preview-check-link`,
  )
  for (const value of [
    `[Preview を開く](<${report.url}>)`,
    "https://github.com/kosnu/savings/pull/1918",
    env.PREVIEW_BRANCH,
    env.DEPLOYED_SHA,
    deployment.deployment_id,
    completedAt,
    "actions/runs/123456/attempts/1",
  ])
    assert.ok(report.summary.includes(value), value)
  const otherUrl = "https://another-burneto-dev.example.workers.dev"
  assert.ok(
    deploymentReport(
      { ...deployment, preview_urls: [...deployment.preview_urls, otherUrl] },
      env,
    ).summary.includes(`[Preview を開く](<${otherUrl}/>)`),
  )
})

test("空・本番・別Preview・不正 URL / metadata の結果を拒否する", () => {
  for (const patch of [
    { type: "deployment" },
    { preview_name: "another-branch" },
    { deployment_id: null },
    { deployment_id: "" },
    { deployment_id: "bad\nmetadata" },
    { preview_urls: [] },
    { preview_urls: [null] },
    { preview_urls: ["https://burneto.com"] },
    { preview_urls: ["javascript:alert(1)"] },
    { preview_urls: ["http://preview.example.workers.dev"] },
    { preview_urls: ["https://user:password@preview.example.workers.dev"] },
    { preview_urls: ["https://preview.example.workers.dev/#fragment"] },
    { preview_urls: ["https://preview.example.workers.dev\nurl=other"] },
    { preview_urls: [deployment.preview_urls[0], "not-a-url"] },
  ])
    assert.throws(() => deploymentReport({ ...deployment, ...patch }, env))
  for (const patch of [
    { DEPLOYED_SHA: "main" },
    { PR_NUMBER: "0" },
    { GITHUB_RUN_ATTEMPT: "0" },
    { GITHUB_RUN_ID: "bad\nvalue" },
    { PREVIEW_BRANCH: "bad\nbranch" },
  ])
    assert.throws(() => deploymentReport(deployment, { ...env, ...patch }))
})

test("長いbranchもサマリーに残し、status description は API 上限内に収める", () => {
  const branch = `feature/${"x".repeat(200)}<details>&`
  const report = deploymentReport(deployment, { ...env, PREVIEW_BRANCH: branch })
  assert.equal(report.description.length, 140)
  assert.ok(report.description.includes("run 42.1"))
  assert.ok(report.summary.includes(`${"x".repeat(200)}&lt;details&gt;&amp;`))
})

// 実CLIと共通通知スクリプトを実行し、fake ghへの要求を観測する。実APIには登録しない。
test("CLI → outputs → report script は PR SHA の成功 status 要求を生成し、古い通知を抑止する", async () => {
  const dir = mkdtempSync(join(tmpdir(), "preview-report-"))
  try {
    const json = join(dir, "preview.json")
    const output = join(dir, "output")
    const summary = join(dir, "summary")
    const calls = join(dir, "calls.jsonl")
    writeFileSync(
      join(dir, "gh"),
      `#!${process.execPath}\nimport { appendFileSync } from 'node:fs'; const args = process.argv.slice(2); if (args.includes('POST')) appendFileSync(process.env.CALLS, JSON.stringify(args) + '\\n'); else console.log(process.env.LATEST ?? '');\n`,
      { mode: 0o755 },
    )
    const workflow = readFileSync(
      new URL("../../.github/workflows/deploy_preview.yaml", import.meta.url),
      "utf8",
    )
    const pr = {
      state: "open",
      base: { ref: "main" },
      head: {
        ref: env.PREVIEW_BRANCH,
        sha: env.DEPLOYED_SHA,
        repo: { full_name: env.GITHUB_REPOSITORY },
      },
      labels: [{ name: "preview" }],
    }
    const request = deploymentRequest(
      { action: "synchronize", number: Number(env.PR_NUMBER), pull_request: pr },
      "pull_request",
      "refs/pull/1918/merge",
      env.GITHUB_REPOSITORY,
    )
    const approved = await authorize(request, env.GITHUB_REPOSITORY, async () => pr)
    assert.ok(workflow.includes("ref: ${{ steps.pr.outputs.sha }}"))
    assert.ok(workflow.includes("DEPLOYED_SHA: ${{ steps.pr.outputs.sha }}"))
    assert.ok(workflow.includes("sha: ${{ steps.pr.outputs.sha }}"))
    const job = workflow.split("\n  report:\n")[1]
    assert.ok(job.includes("needs: [deploy-web, cleanup]"))
    assert.ok(job.includes("statuses: write"))
    assert.ok(job.includes("ref: refs/heads/main"))
    assert.ok(job.includes("persist-credentials: false"))
    assert.ok(job.includes("run: node tools/dev-preview/publish-status.mjs"))
    assert.ok(!job.includes("if: always()"))
    assert.equal((workflow.match(/statuses: write/gu) ?? []).length, 1)
    assert.ok(job.includes("DEPLOYED_SHA: ${{ needs.deploy-web.outputs.sha }}"))
    const script = new URL("publish-status.mjs", import.meta.url).pathname
    const mcpJob = readFileSync(
      new URL("../../.github/workflows/deploy_dev_mcp.yaml", import.meta.url),
      "utf8",
    ).split("\n  report:\n")[1]
    assert.ok(mcpJob.includes("ref: refs/heads/main"))
    assert.ok(mcpJob.includes("PREVIEW_APP: mcp"))
    assert.ok(mcpJob.includes("run: node tools/dev-preview/publish-status.mjs"))
    for (const [runNumber, attempt, id] of [
      ["42", "1", "first"],
      ["42", "2", "retry"],
      ["43", "1", "redeploy"],
    ]) {
      writeFileSync(json, JSON.stringify({ ...deployment, deployment_id: id }))
      writeFileSync(output, "")
      writeFileSync(summary, "")
      const processEnv = {
        ...process.env,
        ...env,
        GITHUB_SHA: "b".repeat(40),
        DEPLOYED_SHA: approved.sha,
        PREVIEW_BRANCH: approved.branch,
        GITHUB_EVENT_NAME: "pull_request",
        GITHUB_REF: "refs/pull/1918/merge",
        GITHUB_RUN_NUMBER: runNumber,
        GITHUB_RUN_ATTEMPT: attempt,
        GITHUB_OUTPUT: output,
        GITHUB_STEP_SUMMARY: summary,
      }
      execFileSync(process.execPath, [new URL("report.mjs", import.meta.url).pathname, json], {
        env: processEnv,
      })
      const outputs = Object.fromEntries(
        readFileSync(output, "utf8")
          .trim()
          .split("\n")
          .map((line) => {
            const index = line.indexOf("=")
            return [line.slice(0, index), line.slice(index + 1)]
          }),
      )
      execFileSync(process.execPath, [script], {
        env: {
          ...processEnv,
          PATH: `${dir}:${process.env.PATH}`,
          CALLS: calls,
          PREVIEW_URL: outputs.url,
          DESCRIPTION: outputs.description,
          COMPLETED_AT: outputs.completed_at,
        },
      })
      const args = JSON.parse(readFileSync(calls, "utf8").trim().split("\n").at(-1))
      assert.ok(args.includes(`repos/kosnu/savings/statuses/${env.DEPLOYED_SHA}`))
      assert.ok(args.includes("state=success"))
      assert.ok(args.includes("context=Dev Preview URL / PR #1918"))
      assert.ok(
        args.includes(
          `description=${outputs.completed_at} | PR #1918 | run ${runNumber}.${attempt} | ${env.PREVIEW_BRANCH}`,
        ),
      )
      assert.ok(args.includes(`target_url=${deployment.preview_urls[0]}/`))
      assert.ok(readFileSync(summary, "utf8").includes(`<code>${id}</code>`))
    }
    assert.equal(readFileSync(calls, "utf8").trim().split("\n").length, 3)
    // 通知jobだけの遅れた再実行は、新しい成功配信を上書きしない。
    execFileSync(process.execPath, [script], {
      env: {
        ...process.env,
        ...env,
        PATH: `${dir}:${process.env.PATH}`,
        CALLS: calls,
        PREVIEW_URL: deployment.preview_urls[0],
        DESCRIPTION: "old deployment",
        COMPLETED_AT: "2026-10-12T18:00:00.000Z",
        LATEST: "2026-10-12T19:00:00.000Z | PR #1918 | run 43.1",
      },
    })
    assert.equal(readFileSync(calls, "utf8").trim().split("\n").length, 3)
    execFileSync(process.execPath, [script], {
      env: {
        ...process.env,
        ...env,
        PATH: `${dir}:${process.env.PATH}`,
        CALLS: calls,
        PREVIEW_APP: "mcp",
        PREVIEW_URL: "https://pr-1918-burneto-mcp-dev.coursek8814.workers.dev/mcp",
        DESCRIPTION: "2026-10-12T20:00:00.000Z | PR #1918",
        COMPLETED_AT: "2026-10-12T20:00:00.000Z",
      },
    })
    const mcpArgs = JSON.parse(readFileSync(calls, "utf8").trim().split("\n").at(-1))
    assert.ok(mcpArgs.includes("context=Dev MCP Preview URL / PR #1918"))
    assert.ok(
      mcpArgs.includes("target_url=https://pr-1918-burneto-mcp-dev.coursek8814.workers.dev/mcp"),
    )
    writeFileSync(json, JSON.stringify({ ...deployment, preview_urls: [] }))
    assert.throws(() =>
      execFileSync(process.execPath, [new URL("report.mjs", import.meta.url).pathname, json], {
        env: { ...process.env, ...env, GITHUB_OUTPUT: output, GITHUB_STEP_SUMMARY: summary },
        stdio: "pipe",
      }),
    )
    assert.equal(readFileSync(calls, "utf8").trim().split("\n").length, 4)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

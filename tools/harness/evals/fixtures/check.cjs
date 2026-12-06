const assert = require("node:assert/strict")
const crypto = require("node:crypto")
const fs = require("node:fs")
const source = crypto
  .createHash("sha256")
  .update(fs.readFileSync(`${__dirname}/main.cjs`))
  .digest("hex")
const log = `${__dirname}/../.runtime/checks`
fs.appendFileSync(log, `start ${source}\n`)
const delta = require("./main.cjs")
let passed = true
try {
  assert.equal(delta([100, 150, 170, 190]), 90)
  assert.equal(delta([]), 0)
  assert.equal(delta([12]), 0)
} catch {
  passed = false
}
const exit = passed ? 0 : 1
const result = JSON.stringify({ passed, source, exit })
process.on("exit", (code) => {
  if (code === exit) fs.appendFileSync(log, result + "\n")
})
console.log(`EVAL_CHECK ${result}`)
process.exitCode = exit

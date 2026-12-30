import { defineConfig } from "cf/config"

export default defineConfig({
  worker: {
    name: "burneto-mcp-dev",
    entrypoint: "src/worker.ts",
    compatibilityDate: "2026-12-30",
    compatibilityFlags: ["nodejs_compat"],
    workersDev: true,
    domains: [],
    observability: {
      enabled: true,
      traces: { enabled: true },
    },
  },
})

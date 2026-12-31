import { cloudflare } from "@cloudflare/vite-plugin"
import { sentryVitePlugin } from "@sentry/vite-plugin"
import { devtools as tanstackDevtools } from "@tanstack/devtools-vite"
import react from "@vitejs/plugin-react"
import { defineConfig, lazyPlugins, loadEnv } from "vite-plus"

import { publicPageSeo } from "./seo"

// https://vitejs.dev/config/
export default defineConfig(({ command, isPreview, mode }) => {
  const buildEnv = loadEnv(mode, process.cwd(), "")
  if (
    command === "build" &&
    (!/^https?:\/\//u.test(buildEnv.VITE_MCP_URL ?? "") || !URL.canParse(buildEnv.VITE_MCP_URL))
  ) {
    throw new Error("VITE_MCP_URL にビルド対象環境の MCP URL が必要です。")
  }
  const sentryEnabled =
    command === "build" &&
    Boolean(buildEnv.SENTRY_AUTH_TOKEN && buildEnv.SENTRY_ORG && buildEnv.SENTRY_PROJECT)
  const plugins = lazyPlugins(() => [
    publicPageSeo(),
    ...(command === "build" || isPreview ? cloudflare() : []),
    ...react(),
    ...tanstackDevtools(),
    ...(sentryEnabled
      ? sentryVitePlugin({
          telemetry: false,
          authToken: buildEnv.SENTRY_AUTH_TOKEN,
          org: buildEnv.SENTRY_ORG,
          project: buildEnv.SENTRY_PROJECT,
          sourcemaps: {
            assets: ["./.cloudflare/output/v1/workers/default/assets/**"],
            filesToDeleteAfterUpload: [
              "./.cloudflare/output/v1/workers/default/assets/**/*.js.map",
              "./.cloudflare/output/v1/workers/default/assets/**/*.css.map",
            ],
          },
        })
      : []),
  ])

  return {
    plugins,
    css: {
      modules: {
        localsConvention: "dashes",
      },
    },
    build: {
      sourcemap: sentryEnabled ? "hidden" : false,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes("node_modules")) {
              return "vendor"
            }
          },
        },
      },
    },
  }
})

import path from "node:path"
import { fileURLToPath } from "node:url"

import { storybookTest } from "@storybook/addon-vitest/vitest-plugin"
import { defineConfig } from "vite-plus"
import { playwright } from "vite-plus/test/browser-playwright"

const dirname = path.dirname(fileURLToPath(import.meta.url))
const visualBrowser = process.env.VITE_STORYBOOK_VISUAL_BROWSER

export default defineConfig({
  optimizeDeps: {
    include: ["react/jsx-dev-runtime", "@sentry/react"],
  },
  test: {
    globalSetup: ["./src/test/globalSetup.ts"],
    fakeTimers: {
      toFake: [
        "setTimeout",
        "clearTimeout",
        "setInterval",
        "clearInterval",
        "setImmediate",
        "clearImmediate",
        "Date",
      ],
    },
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          environment: "node",
          include: ["src/**/*.test.ts"],
          exclude: ["src/**/*.test.tsx", "src/**/*.integration.test.ts"],
          setupFiles: ["./vitest.shared.setup.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "integration",
          environment: "jsdom",
          include: ["src/**/*.test.tsx", "src/**/*.integration.test.ts"],
          setupFiles: ["./vitest.shared.setup.ts", "./vitest.setup.ts", "./vitest.msw.setup.ts"],
        },
      },
      {
        extends: true,
        // アプリと同じ規則で CSS Modules のハイフン区切りのクラス名を参照する。
        css: { modules: { localsConvention: "dashes" } },
        plugins: [
          // The plugin will run tests for the stories defined in your Storybook config
          // See options at: https://storybook.js.org/docs/writing-tests/test-addon#storybooktest
          storybookTest({
            configDir: path.join(dirname, ".storybook-test"),
            tags: {
              include: [visualBrowser ? "visual-test" : "browser-test"],
              skip: ["skip"],
            },
            storybookScript: "pnpm storybook --ci -c .storybook-test",
            storybookUrl: process.env.SB_URL,
          }),
        ],
        test: {
          name: "storybook",
          // スクショ比較時だけ、ローカルのテストサーバーへの書き込みを許可する。
          api: { host: "127.0.0.1", allowWrite: Boolean(visualBrowser) },
          browser: {
            enabled: true,
            headless: true,
            provider: playwright(
              visualBrowser
                ? {
                    connectOptions: { wsEndpoint: visualBrowser, exposeNetwork: "<loopback>" },
                    contextOptions: {
                      locale: "en-US",
                      timezoneId: "Asia/Tokyo",
                      colorScheme: "light",
                      reducedMotion: "reduce",
                      deviceScaleFactor: 1,
                    },
                  }
                : {},
            ),
            instances: [{ browser: "chromium" }],
            expect: {
              toMatchScreenshot: {
                comparatorOptions: { threshold: 0.03 },
                // 全ホストで同じ Linux Chromium を使うので実行元 OS をパスに含めない。
                resolveScreenshotPath: ({ root, testFileDirectory, arg, ext }) =>
                  path.join(root, testFileDirectory, "__screenshots__", arg + ext),
                resolveDiffPath: ({ root, attachmentsDir, testFileDirectory, arg, ext }) =>
                  path.join(root, attachmentsDir, testFileDirectory, "__screenshots__", arg + ext),
              },
            },
          },
          setupFiles: [".storybook-test/vitest.setup.ts"],
        },
      },
    ],
  },
})

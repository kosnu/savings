import { execFileSync } from "node:child_process"
import { existsSync } from "node:fs"

import { defineConfig } from "vite-plus"

export default defineConfig({
  // リポジトリ共通ゲートの採用判断: docs/ai-driven-development/aidd-checker-operations.md の Repository verification
  staged: {
    "*": {
      title: "Check staged files",
      task: (files) => {
        const existingFiles = files.filter((file) => existsSync(file))
        const goFiles = existingFiles.filter((file) => file.endsWith(".go"))
        if (goFiles.length > 0) {
          const unformattedGoFiles = execFileSync("gofmt", ["-l", ...goFiles], {
            encoding: "utf8",
            stdio: ["ignore", "pipe", "inherit"],
          }).trim()
          if (unformattedGoFiles) {
            throw new Error(`gofmtによる整形が必要です:\n${unformattedGoFiles}`)
          }
        }
        execFileSync("go", ["-C", "tools/harness/checker", "vet", "./..."], {
          stdio: "inherit",
        })
        if (existingFiles.length > 0) {
          execFileSync("vp", ["check", "--no-error-on-unmatched-pattern", ...existingFiles], {
            stdio: "inherit",
          })
        }
      },
    },
  },
  fmt: {
    semi: false,
    trailingComma: "all",
    ignorePatterns: [
      ".aidd/**",
      ".vscode/**",
      "coverage/**",
      "apps/web/coverage/**",
      "dist/**",
      "apps/web/dist/**",
      "node_modules/**",
      "storybook-static/**",
      "apps/web/storybook-static/**",
      "generators/**",
      "apps/web/generators/**",
      "public/mockServiceWorker.js",
      "apps/web/public/mockServiceWorker.js",
    ],
    sortImports: {},
  },
  lint: {
    plugins: ["react", "jsx-a11y", "typescript", "oxc"],
    jsPlugins: [
      {
        name: "react-hooks-js",
        specifier: "eslint-plugin-react-hooks",
      },
      "./tools/lint/feature-boundaries.mjs",
      "./tools/lint/selection-trigger.mjs",
    ],
    categories: {
      correctness: "error",
    },
    rules: {
      "react/rules-of-hooks": "error",
      "react/exhaustive-deps": "warn",
      "react-hooks-js/refs": "error",
      "react-hooks-js/set-state-in-effect": "error",
      "react-hooks-js/immutability": "error",
      "react/no-array-index-key": "error",
      "jsx_a11y/label-has-associated-control": "error",
      "jsx_a11y/no-autofocus": "off",
      "eslint/eqeqeq": "error",
      "eslint/no-duplicate-imports": "error",
      "eslint/no-shadow": "error",
      "oxc/no-barrel-file": [
        "error",
        {
          threshold: 0,
        },
      ],
      "typescript/prefer-nullish-coalescing": "error",
      "typescript/prefer-optional-chain": "error",
      "typescript/no-explicit-any": "error",
      "typescript/prefer-ts-expect-error": "error",
      "typescript/no-floating-promises": "error",
      "typescript/no-misused-promises": [
        "error",
        {
          checksVoidReturn: false,
        },
      ],
      "typescript/promise-function-async": "error",
      "typescript/no-base-to-string": "error",
      "typescript/restrict-template-expressions": "error",
      "typescript/prefer-promise-reject-errors": "error",
      "typescript/consistent-type-imports": [
        "error",
        {
          prefer: "type-imports",
          fixStyle: "inline-type-imports",
          disallowTypeAnnotations: false,
        },
      ],
      "typescript/no-import-type-side-effects": "error",
      "typescript/consistent-type-assertions": [
        "error",
        {
          assertionStyle: "never",
        },
      ],
      "typescript/no-non-null-assertion": "error",
      "feature-boundaries/public-imports": "error",
      "feature-boundaries/component-entry": "error",
      "selection-trigger/use-shared": "error",
    },
    settings: {
      "jsx-a11y": {
        components: {
          "TextField.Root": "input",
          DayPicker: "input",
        },
      },
    },
    ignorePatterns: [
      ".vscode/**",
      "coverage/**",
      "apps/web/coverage/**",
      "dist/**",
      "apps/web/dist/**",
      "node_modules/**",
      "storybook-static/**",
      "apps/web/storybook-static/**",
      "generators/**",
      "apps/web/generators/**",
      "public/mockServiceWorker.js",
      "apps/web/public/mockServiceWorker.js",
    ],
    overrides: [
      {
        files: ["src/**/*.{ts,tsx}", "apps/web/src/**/*.{ts,tsx}"],
        rules: {
          "eslint/no-restricted-properties": [
            "error",
            { property: "setQueryData", message: "データは再取得または無効化で反映してください。" },
            {
              property: "setQueriesData",
              message: "データは再取得または無効化で反映してください。",
            },
          ],
          "eslint/no-restricted-imports": [
            "error",
            {
              paths: [
                {
                  name: "@supabase/supabase-js",
                  importNames: ["createClient"],
                  message: "既存の Supabase クライアント生成箇所を使ってください。",
                },
              ],
            },
          ],
        },
      },
      {
        files: ["src/test/**", "apps/web/src/test/**"],
        rules: {
          "eslint/no-restricted-properties": "off",
          "eslint/no-restricted-imports": "off",
        },
      },
      {
        files: ["src/test/helpers/**/*.{ts,tsx}", "apps/web/src/test/helpers/**/*.{ts,tsx}"],
        rules: {
          "eslint/no-restricted-imports": [
            "error",
            { paths: ["@testing-library/react", "storybook/test"] },
          ],
        },
      },
      {
        files: ["**/*.test.{ts,tsx}", "**/*.stories.{ts,tsx}"],
        rules: {
          "eslint/no-restricted-properties": "off",
          "eslint/no-restricted-imports": "off",
        },
      },
      {
        files: [
          "src/lib/{supabase,explicitLogin,accountDeletion}.ts",
          "apps/web/src/lib/{supabase,explicitLogin,accountDeletion}.ts",
        ],
        rules: {
          "eslint/no-restricted-imports": "off",
        },
      },
      {
        files: ["**/*.stories.tsx"],
        rules: {
          "react/rules-of-hooks": "off",
          "typescript/no-floating-promises": "off",
        },
      },
      {
        files: ["src/types/database.types.ts", "apps/web/src/types/database.types.ts"],
        rules: {
          "typescript/no-redundant-type-constituents": "off",
        },
      },
      {
        files: ["src/test/test-utils.tsx", "apps/web/src/test/test-utils.tsx"],
        rules: {
          "oxc/no-barrel-file": "off",
        },
      },
      {
        files: ["**/*.test.ts", "**/*.test.tsx"],
        rules: {
          "typescript/no-floating-promises": "off",
          "typescript/no-non-null-assertion": "off",
          "typescript/consistent-type-assertions": "off",
        },
      },
    ],
    options: {
      typeAware: true,
      typeCheck: true,
    },
  },
})

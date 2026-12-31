import type { StorybookConfig } from "@storybook/react-vite"

// Storybook は既定で MSW backed stories を使うため、ローカルの env ファイルなしでも
// アプリ共通の env validation が通るように非 secret の既定値を補う。
process.env.VITE_SUPABASE_URL ??= "http://127.0.0.1:54321"
process.env.VITE_SUPABASE_PUBLISHABLE_KEY ??= "test-dummy-key"
process.env.VITE_MCP_URL ??= "http://127.0.0.1:8787/mcp"

const config: StorybookConfig = {
  stories: ["../src/**/*.stories.@(js|jsx|mjs|ts|tsx)"],
  addons: ["storybook-addon-mock-date", "@storybook/addon-vitest"],
  framework: {
    name: "@storybook/react-vite",
    options: {},
  },
}
export default config

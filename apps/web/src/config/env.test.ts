import { afterEach, expect, test, vi } from "vite-plus/test"

afterEach(() => {
  vi.unstubAllEnvs()
})

test.each([
  ["production", true, "https://mcp.burneto.com/mcp"],
  ["development", true, "https://pr-42-burneto-mcp-dev.coursek8814.workers.dev/mcp"],
  ["development", false, "http://127.0.0.1:8787/mcp"],
] as const)("環境からMCP URLを取得する: %s, %s, %s", async (mode, prod, url) => {
  vi.resetModules()
  vi.stubEnv("MODE", mode)
  vi.stubEnv("PROD", prod)
  vi.stubEnv("VITE_MCP_URL", url)
  const { env } = await import("./env")
  expect(env.MCP_URL).toBe(url)
})

test.each(["development", "production"] as const)(
  "配信時はMCP URLを暗黙に補わない: %s",
  async (mode) => {
    vi.resetModules()
    vi.stubEnv("MODE", mode)
    vi.stubEnv("PROD", true)
    vi.stubEnv("VITE_MCP_URL", undefined)
    await expect(import("./env")).rejects.toThrow("MCP_URL")
  },
)

test("ローカル開発では既定のポートを使える", async () => {
  vi.resetModules()
  vi.stubEnv("MODE", "development")
  vi.stubEnv("PROD", false)
  vi.stubEnv("VITE_MCP_URL", undefined)
  const { env } = await import("./env")
  expect(env.MCP_URL).toBe("http://127.0.0.1:8787/mcp")
})

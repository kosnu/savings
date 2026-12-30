import { cloudflare } from "@cloudflare/vite-plugin"
import { defineConfig } from "vite-plus"

export default defineConfig(({ command, mode }) => ({
  plugins: mode !== "test" && (command === "serve" || command === "build") ? [cloudflare()] : [],
}))

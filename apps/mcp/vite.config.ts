import { cloudflare } from "@cloudflare/vite-plugin"
import { defineConfig } from "vite-plus"

export default defineConfig(({ command }) => ({
  plugins: command === "serve" || command === "build" ? [cloudflare()] : [],
}))

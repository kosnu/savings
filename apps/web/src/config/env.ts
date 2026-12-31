import * as z from "zod"

function emptyStringToUndefined(value: unknown) {
  return value === "" ? undefined : value
}

function createEnv() {
  const mode = import.meta.env.MODE

  const EnvSchema = z.object({
    MODE: z.enum(["development", "production", "test"]),
    PROD: z.boolean(),

    FIRESTORE_DATABASE_ID: z.string().default("(default)"),

    FIRESTORE_EMULATOR_HOST: z.string().default("localhost:8080"),

    SENTRY_DSN: z.preprocess(emptyStringToUndefined, z.string().url().optional()),
    SENTRY_ENVIRONMENT: z.preprocess(emptyStringToUndefined, z.string().min(1).optional()),

    MCP_URL: z.url({ protocol: /^https?$/u }),
    SUPABASE_URL: z.string().default("http://localhost:54321"),
    SUPABASE_PUBLISHABLE_KEY: z.string().min(1, "VITE_SUPABASE_PUBLISHABLE_KEY is required"),
  })

  const envVars = Object.entries(import.meta.env).reduce<Record<string, string>>((acc, curr) => {
    const [key, value] = curr
    if (key.startsWith("VITE_")) {
      acc[key.replace("VITE_", "")] = value
    }
    return acc
  }, {})

  // ローカル開発だけは既定のMCP開発ポートを使用する。配信時は必ずビルド設定を渡す。
  if (mode === "development" && !import.meta.env.PROD) {
    envVars.MCP_URL ??= "http://127.0.0.1:8787/mcp"
  }

  const parsedEnv = EnvSchema.safeParse({ ...envVars, MODE: mode, PROD: import.meta.env.PROD })

  if (!parsedEnv.success) {
    throw new Error(
      `Invalid env provided.
The following variables are missing or invalid:
${Object.entries(parsedEnv.error.flatten().fieldErrors)
  .map(([k, v]) => `- ${k}: ${v?.join(", ") ?? ""}`)
  .join("\n")}
`,
    )
  }

  return parsedEnv.data
}

export const env = createEnv()

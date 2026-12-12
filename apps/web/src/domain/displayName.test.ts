import { describe, expect, test } from "vite-plus/test"

import profile from "../../../../docs/harness/contracts/account/profile.json"
import attributes from "../../../../docs/harness/contracts/user-account-attributes.json"
import { DISPLAY_NAME_MAX_LENGTH, displayNameSchema, toInitialDisplayName } from "./displayName"

describe("displayNameSchema", () => {
  test("表示名の入力上限と初期化上限がアカウント属性の契約に一致する", () => {
    const name = attributes.attributes.find((attribute) => attribute.id === "name")
    expect(DISPLAY_NAME_MAX_LENGTH).toBe(name?.validation.max_length)
    expect(DISPLAY_NAME_MAX_LENGTH).toBe(name?.initialization.max_length)
  })

  test("64文字の表示名を受け入れる", () => {
    expect(displayNameSchema.safeParse("a".repeat(DISPLAY_NAME_MAX_LENGTH)).success).toBe(true)
  })

  test("65文字の表示名を拒否する", () => {
    const result = displayNameSchema.safeParse("a".repeat(DISPLAY_NAME_MAX_LENGTH + 1))

    expect(result.success).toBe(false)
    if (result.success) return

    expect(result.error.issues[0]?.message).toBe("Display name must be 64 characters or less")
  })

  test("Unicodeコードポイントで文字数を判定する", () => {
    expect(displayNameSchema.safeParse("😀".repeat(DISPLAY_NAME_MAX_LENGTH)).success).toBe(true)
    expect(displayNameSchema.safeParse("😀".repeat(DISPLAY_NAME_MAX_LENGTH + 1)).success).toBe(
      false,
    )
  })
})

describe("toInitialDisplayName", () => {
  test.each(profile.examples)("$name", ({ given, then }) => {
    expect(toInitialDisplayName(given)).toBe(then.displayName)
  })

  test("64文字の初期表示名を維持する", () => {
    expect(toInitialDisplayName({ name: "a".repeat(DISPLAY_NAME_MAX_LENGTH) })).toBe(
      "a".repeat(DISPLAY_NAME_MAX_LENGTH),
    )
  })

  test("65文字の初期表示名を先頭64コードポイントに切り詰める", () => {
    expect(toInitialDisplayName({ name: "😀".repeat(DISPLAY_NAME_MAX_LENGTH + 1) })).toBe(
      "😀".repeat(DISPLAY_NAME_MAX_LENGTH),
    )
  })
})

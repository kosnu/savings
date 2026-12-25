/// <reference lib="es2022.intl" />

import * as z from "zod"

const emojiSegmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" })
const emojiSchema = z.emoji()

export const categoryEmojiSchema = z
  .string()
  .refine(
    (value) =>
      value === "" ||
      (Array.from(value).length <= 16 &&
        emojiSchema.safeParse(value).success &&
        Array.from(emojiSegmenter.segment(value)).length === 1),
    "validation.categoryEmoji.invalid",
  )

export const CATEGORY_NAME_MAX_LENGTH = 20

export const categoryNameSchema = z
  .string()
  .refine((value) => value.trim().length > 0, "Category name cannot be empty")
  .max(
    CATEGORY_NAME_MAX_LENGTH,
    `Category name must be ${CATEGORY_NAME_MAX_LENGTH} characters or less`,
  )

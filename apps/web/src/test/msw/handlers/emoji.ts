import { type DelayMode, delay, http, HttpResponse } from "msw"

interface EmojiOptions {
  baseUrl?: string
  durationOrMode?: number | DelayMode
  error?: boolean
}

export function createEmojiHandlers({
  baseUrl = "https://cdn.jsdelivr.net/npm/emojibase-data@latest",
  durationOrMode = 0,
  error = false,
}: EmojiOptions = {}) {
  return [
    http.get(`${baseUrl}/:locale/data.json`, async ({ params }) => {
      await delay(durationOrMode)
      if (error) return HttpResponse.error()
      const ja = params.locale === "ja"
      return HttpResponse.json([
        { emoji: "🍜", group: 4, version: 0.6, label: ja ? "ラーメン" : "ramen" },
        { emoji: "🍣", group: 4, version: 0.6, label: ja ? "すし" : "sushi" },
        { emoji: "🚲", group: 5, version: 0.6, label: ja ? "自転車" : "bicycle" },
      ])
    }),
    http.get(`${baseUrl}/:locale/messages.json`, ({ params }) => {
      const ja = params.locale === "ja"
      return HttpResponse.json({
        groups: [
          { key: "food-drink", order: 4, message: ja ? "飲食" : "food & drink" },
          { key: "travel-places", order: 5, message: ja ? "旅行と場所" : "travel & places" },
        ],
        subgroups: [],
        skinTones: [],
      })
    }),
  ]
}

export interface CategorySettingsItem {
  category: {
    id: number
    bookId: number
    name: string
    emoji?: string | null
  }
  pinned: boolean
  budgetStatus: "amount" | "none" | "unset"
  budgetAmount: number | null
}

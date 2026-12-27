export interface CategoryNameUpdateInput {
  categoryId: number
  name: string
  emoji?: string
  pinned: boolean
  budgetAmount: number | null
  budgetAction: "keep" | "set" | "unset"
}

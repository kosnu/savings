import type { Tables } from "./database.types"

export type CategoryRow = Tables<"categories">

export interface Category {
  id: number
  bookId: number
  name: string
  emoji?: string | null
  createdDate: Date
  updatedDate: Date
}

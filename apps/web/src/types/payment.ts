import type { Tables } from "./database.types"

export type PaymentRow = Tables<"payments">

export interface Payment {
  id?: number
  categoryId: number | null
  category?: PaymentCategory | null
  note: string
  amount: number
  date: Date
  bookId: number
  createdDate: Date
  updatedDate: Date
}

export type PaymentId = NonNullable<Payment["id"]>

export interface PaymentCategory {
  id: number
  name: string
  emoji?: string | null
}

export interface PaymentDetails extends Omit<Payment, "id" | "categoryId"> {
  id: PaymentId
  category: PaymentCategory | null
}

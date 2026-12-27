import { queryOptions, useQuery, useSuspenseQuery } from "@tanstack/react-query"

import type { Category } from "../../../types/category"
import { categoryQueryKeys } from "../queryKeys"
import { fetchCategories } from "./fetchCategories"

interface UseCategoriesReturn {
  data: Category[]
}

const categoriesQueryOptions = queryOptions({
  queryKey: categoryQueryKeys.list,
  queryFn: async () => fetchCategories(),
  // カテゴリ保存で無効化された場合だけ、次の表示時に再取得する。
  staleTime: Infinity,
  // 不要な自動再フェッチトリガーを無効化します。
  refetchOnWindowFocus: false,
  refetchOnReconnect: false,
})

export function useCategories(): UseCategoriesReturn {
  const query = useSuspenseQuery(categoriesQueryOptions)

  return {
    data: query.data,
  }
}

export function usePrefetchCategories() {
  return useQuery(categoriesQueryOptions).data
}

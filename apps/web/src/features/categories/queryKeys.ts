import type { QueryClient, QueryKey } from "@tanstack/react-query"

export const categoryQueryKeys = {
  all: ["categories"],
  list: ["categories", "list"],
  settingsItems: ["categories", "settingsItems"],
} as const

export class CategoryRefreshError extends Error {}

export async function invalidateCategoryQueries(
  queryClient: QueryClient,
  ...relatedKeys: QueryKey[]
): Promise<void> {
  try {
    await Promise.all(
      [categoryQueryKeys.all, ...relatedKeys].map(async (queryKey) =>
        queryClient.invalidateQueries({ queryKey }, { throwOnError: true }),
      ),
    )
  } catch {
    throw new CategoryRefreshError("Failed to refresh categories.")
  }
}

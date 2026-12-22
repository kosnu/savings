export function formatCategoryLabel(name: string, emoji?: string | null): string {
  return emoji ? `${name} ${emoji}` : name
}

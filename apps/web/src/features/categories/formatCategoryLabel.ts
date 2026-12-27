export function formatCategoryLabel(name: string, emoji?: string | null): string {
  return emoji ? `${emoji} ${name}` : name
}

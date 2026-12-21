export function hasAccess(
  granted: readonly string[] | undefined | null,
  required: string | readonly string[],
  match?: 'all'
): boolean

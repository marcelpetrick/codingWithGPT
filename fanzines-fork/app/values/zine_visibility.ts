export const ZineVisibility = {
  UNLISTED: 1,
  PUBLIC: 2,
} as const

export type ZineVisibility = (typeof ZineVisibility)[keyof typeof ZineVisibility]

export const ZineVisibilitySlug = {
  [ZineVisibility.UNLISTED]: 'unlisted',
  [ZineVisibility.PUBLIC]: 'public',
} as const

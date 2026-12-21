export const ZinePublicationStatus = {
  ACTIVE: 1,
  UNPUBLISHED: 2,
  TAKEN_DOWN: 3,
} as const

export type ZinePublicationStatus =
  (typeof ZinePublicationStatus)[keyof typeof ZinePublicationStatus]

export const ZinePublicationStatusSlug = {
  [ZinePublicationStatus.ACTIVE]: 'active',
  [ZinePublicationStatus.UNPUBLISHED]: 'unpublished',
  [ZinePublicationStatus.TAKEN_DOWN]: 'taken_down',
} as const

export const BillingKind = {
  ANNUAL: 1,
  LIFETIME: 2,
} as const

export type BillingKind = (typeof BillingKind)[keyof typeof BillingKind]

export const BillingKindSlug = {
  [BillingKind.ANNUAL]: 'annual',
  [BillingKind.LIFETIME]: 'lifetime',
} as const

export type BillingKindSlug = (typeof BillingKindSlug)[BillingKind]

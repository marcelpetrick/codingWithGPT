export const EntitlementStatus = {
  ACTIVE: 1,
  CANCELED: 2,
  EXPIRED: 3,
} as const

export type EntitlementStatus = (typeof EntitlementStatus)[keyof typeof EntitlementStatus]

export const EntitlementStatusSlug = {
  [EntitlementStatus.ACTIVE]: 'active',
  [EntitlementStatus.CANCELED]: 'canceled',
  [EntitlementStatus.EXPIRED]: 'expired',
} as const

export type EntitlementStatusSlug = (typeof EntitlementStatusSlug)[EntitlementStatus]

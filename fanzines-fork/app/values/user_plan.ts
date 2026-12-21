export const UserPlan = {
  FREE: 1,
  PRO: 2,
} as const

export type UserPlan = (typeof UserPlan)[keyof typeof UserPlan]

export const UserPlanSlug = {
  [UserPlan.FREE]: 'free',
  [UserPlan.PRO]: 'pro',
} as const

export type UserPlanSlug = (typeof UserPlanSlug)[UserPlan]

export const SOCIAL_PROVIDERS = ['google'] as const

export type SocialProvider = (typeof SOCIAL_PROVIDERS)[number]

export const SOCIAL_PROVIDER_MATCHER = new RegExp(`^(${SOCIAL_PROVIDERS.join('|')})$`)

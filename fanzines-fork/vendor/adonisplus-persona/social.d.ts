/** Local fork stub types for @adonisplus/persona/social. See FORK.md. */

export type AnyConstructor = new (...args: any[]) => any

/** The subset of an Ally social user the stub reads. */
export interface SocialUserLike {
  id: string | number
  nickName?: string | null
  name?: string | null
  email?: string | null
  avatarUrl?: string | null
  emailVerificationState?: string | null
  token?: any
  original?: any
}

export interface ResolveSocialIdentityOptions {
  onNewUser(trx: any): Promise<{ status: string; user?: any }>
}

export interface ResolvedSocialIdentity {
  status: string
  user?: any
}

export interface SocialIdentityMembers {
  linkSocialIdentity(provider: string, socialUser: SocialUserLike): Promise<void>
}

export interface SocialIdentityStatics {
  resolveSocialIdentity(
    provider: string,
    socialUser: SocialUserLike,
    options: ResolveSocialIdentityOptions
  ): Promise<ResolvedSocialIdentity>
}

export function withSocialIdentity(): <T extends AnyConstructor>(
  Base: T
) => T & (new (...args: any[]) => SocialIdentityMembers) & SocialIdentityStatics

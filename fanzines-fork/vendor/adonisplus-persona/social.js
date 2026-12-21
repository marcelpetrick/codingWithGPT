/**
 * Local fork stub for @adonisplus/persona/social.
 *
 * Provides the User mixin the fanzines app uses:
 *   - static resolveSocialIdentity(provider, socialUser, { onNewUser })
 *   - instance linkSocialIdentity(provider, socialUser)
 *
 * Identities are stored in the local social_identities table only.
 * The stub never calls an OAuth provider or any network service.
 * See FORK.md for the full list of fork changes.
 */
import db from '@adonisjs/lucid/services/db'

async function rawRows(executor, sql, bindings) {
  const rows = await executor.rawQuery(sql, bindings)
  if (Array.isArray(rows)) return rows
  if (rows && Array.isArray(rows.rows)) return rows.rows
  return []
}

export function withSocialIdentity() {
  return function withSocialIdentityMixin(Base) {
    return class SocialIdentityMixin extends Base {
      /**
       * Resolve a social sign-in to a local user.
       *
       * - Known identity  -> { status: 'login', user }
       * - Email belongs to an existing user without a linked identity
       *                   -> { status: 'link_required' }
       * - Otherwise       -> onNewUser(trx) decides ({ status: 'email_unverified' | 'signup', user })
       */
      static async resolveSocialIdentity(provider, socialUser, options = {}) {
        const providerUserId =
          socialUser && socialUser.id !== undefined && socialUser.id !== null
            ? String(socialUser.id)
            : ''

        // `this` is the concrete app model class (User), not the generated schema
        // base class. Querying through the base would target 'user_schemas'.
        const existing = await rawRows(
          db,
          `SELECT user_id FROM social_identities WHERE provider = ? AND provider_user_id = ?`,
          [provider, providerUserId]
        )
        if (existing.length > 0) {
          const user = await this.findBy('id', existing[0].user_id)
          return { status: 'login', user }
        }

        const email =
          socialUser && socialUser.email ? String(socialUser.email).toLowerCase() : null
        if (email) {
          const emailUser = await this.findBy('email', email)
          if (emailUser) return { status: 'link_required' }
        }

        if (typeof options.onNewUser !== 'function') {
          throw new Error(
            'persona fork stub: resolveSocialIdentity requires options.onNewUser for new identities'
          )
        }
        return db.transaction((trx) => options.onNewUser(trx))
      }

      /** Link (or refresh) the social identity row for this user. Idempotent. */
      async linkSocialIdentity(provider, socialUser) {
        const executor = this.$trx || db
        const now = new Date().toISOString()
        await executor.rawQuery(
          `INSERT INTO social_identities
             (user_id, provider, provider_user_id, email, email_verified,
              avatar_url, nickname, name, meta, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(provider, provider_user_id) DO UPDATE SET
             email = excluded.email,
             email_verified = excluded.email_verified,
             avatar_url = excluded.avatar_url,
             nickname = excluded.nickname,
             name = excluded.name,
             updated_at = excluded.updated_at`,
          [
            this.id,
            provider,
            socialUser && socialUser.id !== undefined && socialUser.id !== null
              ? String(socialUser.id)
              : '',
            socialUser && socialUser.email ? String(socialUser.email).toLowerCase() : null,
            socialUser && socialUser.emailVerificationState === 'verified' ? 1 : 0,
            socialUser && socialUser.avatarUrl ? String(socialUser.avatarUrl) : null,
            socialUser && socialUser.nickName ? String(socialUser.nickName) : null,
            socialUser && socialUser.name ? String(socialUser.name) : null,
            null,
            now,
            now,
          ]
        )
      }
    }
  }
}
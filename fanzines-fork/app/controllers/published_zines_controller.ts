import type { HttpContext } from '@adonisjs/core/http'
import { urlFor } from '@adonisjs/core/services/url_builder'
import ZineImage from '#fanzine/zine_image'
import RequestLocale from '#http/request_locale'
import UserEntitlement from '#models/user_entitlement'
import ZinePublication from '#models/zine_publication'
import ZineAsset from '#models/zine_asset'
import ZinePolicy from '#policies/zine_policy'
import env from '#start/env'
import ZinePublicationTransformer from '#transformers/zine_publication_transformer'

export default class PublishedZinesController {
  async show(ctx: HttpContext) {
    const { bouncer, inertia, params, response } = ctx
    // Global touch: public shareable reader resolves a zine by its unguessable publicId,
    // gated below by ZinePolicy.viewPublished (active snapshot, owner, or moderator).
    const publication = await ZinePublication.query()
      .where('publicId', params.publicId)
      .firstOrFail()

    response.header('Cache-Control', 'private, no-store')
    if (!(await bouncer.with(ZinePolicy).allows('viewPublished', publication))) {
      response.header('X-Robots-Tag', 'noindex, nofollow')
      response.status(publication.isTakenDown() ? 410 : 404)
      return inertia.render('errors/not_found', {})
    }

    if (!publication.isPubliclyReadable()) inertia.encryptHistory()

    const pubLocale = RequestLocale.fromOptional(publication.locale)
    if (pubLocale) pubLocale.applyTo(ctx)

    if (!publication.isIndexable()) response.header('X-Robots-Tag', 'noindex, nofollow')

    const entitlement = await UserEntitlement.forUser(publication.userId)
    const hideBranding = entitlement?.hasActivePro() ?? false
    const baseUrl = env.get('APP_URL').replace(/\/+$/, '')
    const displayTitle = publication.title.trim() || ctx.i18n.t('zines.untitled')
    const ogDescription =
      publication.description?.trim() ||
      (hideBranding
        ? displayTitle
        : ctx.i18n.t('reader.seo.defaultDescription', { title: displayTitle }))

    return inertia.render(
      'zines/show',
      {
        publication: async () => {
          const urls = await ZineAsset.signedUrlsFor(publication)
          return ZinePublicationTransformer.transform(publication, urls).useVariant('forReader')
        },
        hideBranding,
      },
      {
        readerMeta: {
          title: hideBranding ? displayTitle : `${displayTitle} | Fanzines`,
          description: ogDescription,
          ogImage: publication.ogImageKey
            ? new ZineImage(publication.ogImageKey).socialCardUrl(publication.publicId, baseUrl)
            : (pubLocale ?? new RequestLocale()).fallbackOgImageUrl(baseUrl),
          url: `${baseUrl}${urlFor('published_zines.show', { publicId: publication.publicId })}`,
          robots: publication.isIndexable() ? 'index, follow' : 'noindex, nofollow',
        },
      }
    )
  }
}

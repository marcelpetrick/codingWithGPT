import type { HttpContext } from '@adonisjs/core/http'
import ZineImage from '#fanzine/zine_image'
import ZinePublication from '#models/zine_publication'
import ZinePolicy from '#policies/zine_policy'

export default class PublishedZineCoversController {
  async show({ bouncer, params, request, response }: HttpContext) {
    // Global touch: public reader cover lookup by publicId, gated by ZinePolicy.viewPublished.
    const publication = await ZinePublication.query()
      .where('publicId', params.publicId)
      .firstOrFail()

    const canView = await bouncer.with(ZinePolicy).allows('viewPublished', publication)
    if (!canView) {
      return response.status(publication.isTakenDown() ? 410 : 404)
    }

    if (!publication.coverKey) {
      return response.status(404)
    }

    const image = new ZineImage(publication.coverKey)
    const versionMatch = String(request.input('v', '')) === image.cacheToken()
    return image.servePublishedCover(
      response,
      publication.isPubliclyReadable()
        ? versionMatch
          ? 'public, max-age=31536000, immutable'
          : 'public, max-age=300, stale-while-revalidate=3600'
        : 'private, no-store'
    )
  }
}

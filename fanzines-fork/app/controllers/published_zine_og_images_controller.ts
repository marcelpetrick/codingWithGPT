import type { HttpContext } from '@adonisjs/core/http'
import ZineImage from '#fanzine/zine_image'
import ZinePublication from '#models/zine_publication'

export default class PublishedZineOgImagesController {
  async handle({ params, request, response }: HttpContext) {
    // Global touch: public OpenGraph card image lookup by publicId for social crawlers,
    // restricted strictly to active (non-taken-down, non-unpublished) publications.
    const publication = await ZinePublication.query()
      .where('publicId', params.publicId)
      .firstOrFail()

    if (!publication.isPubliclyReadable()) {
      return response.status(publication.isTakenDown() ? 410 : 404)
    }

    if (!publication.ogImageKey) {
      return response.status(404)
    }

    const image = new ZineImage(publication.ogImageKey)
    const versionMatch = String(request.input('v', '')) === image.cacheToken()
    return image.servePublishedCover(
      response,
      versionMatch
        ? 'public, max-age=31536000, immutable'
        : 'public, max-age=300, stale-while-revalidate=86400'
    )
  }
}

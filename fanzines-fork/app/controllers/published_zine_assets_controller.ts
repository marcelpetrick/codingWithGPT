import type { HttpContext } from '@adonisjs/core/http'
import ZineImage from '#fanzine/zine_image'
import ZineAsset from '#models/zine_asset'
import ZinePublication from '#models/zine_publication'
import ZinePolicy from '#policies/zine_policy'

export default class PublishedZineAssetsController {
  async show({ bouncer, params, response }: HttpContext) {
    // Global touch: public reader asset lookup by publicId, gated by ZinePolicy.viewPublished
    // and restricted strictly to assets referenced in the published snapshot document.
    const publication = await ZinePublication.query()
      .where('publicId', params.publicId)
      .firstOrFail()

    const canView = await bouncer.with(ZinePolicy).allows('viewPublished', publication)
    if (!canView) {
      return response.status(publication.isTakenDown() ? 410 : 404)
    }

    const asset = await ZineAsset.referencedFile(publication, params.sha256)
    if (!asset) return response.status(404)

    return new ZineImage(asset.storageKey, asset.mimeType).serveAsset(response)
  }
}

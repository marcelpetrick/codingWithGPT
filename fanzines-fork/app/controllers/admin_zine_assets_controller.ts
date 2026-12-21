import type { HttpContext } from '@adonisjs/core/http'
import ZineImage from '#fanzine/zine_image'
import Zine from '#models/zine'
import ZineAsset from '#models/zine_asset'

export default class AdminZineAssetsController {
  async show({ params, response }: HttpContext) {
    // Global preview is gated by admin.access. Only serve assets of this draft's owner.
    const zine = await Zine.findOrFail(params.zine_id)
    const asset = await ZineAsset.referencedFile(zine, params.sha256)
    if (!asset) return response.status(404)

    response.header('X-Robots-Tag', 'noindex, nofollow')
    return new ZineImage(asset.storageKey, asset.mimeType).serveAsset(response)
  }
}

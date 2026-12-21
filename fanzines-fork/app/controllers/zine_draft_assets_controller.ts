import type { HttpContext } from '@adonisjs/core/http'
import ZineImage from '#fanzine/zine_image'
import ZineAsset from '#models/zine_asset'
import ZinePolicy from '#policies/zine_policy'

export default class ZineDraftAssetsController {
  async show({ auth, bouncer, params, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const zine = await user.related('zines').query().where('id', params.zine_id).firstOrFail()

    await bouncer.with(ZinePolicy).authorize('view', zine)

    const asset = await ZineAsset.referencedFile(zine, params.sha256)
    if (!asset) return response.status(404)

    return new ZineImage(asset.storageKey, asset.mimeType).serveAsset(response)
  }
}

import { inject } from '@adonisjs/core'
import FontUploadService from '#services/font_upload_service'
import type { HttpContext } from '@adonisjs/core/http'
import ZineAsset from '#models/zine_asset'
import ZinePolicy from '#policies/zine_policy'

export default class ZineUploadReservationsController {
  @inject()
  async destroy({ auth, bouncer, params, response }: HttpContext, fonts: FontUploadService) {
    const zine = await auth
      .getUserOrFail()
      .related('zines')
      .query()
      .where('id', params.zine_id)
      .firstOrFail()
    await bouncer.with(ZinePolicy).authorize('update', zine)

    await ZineAsset.writeTransaction(async (trx) => {
      await ZineAsset.releaseReservations(zine, params.editor, trx)
      await fonts.release(zine.userId, params.editor, trx)
    })
    // flow-allow response.md: this background cleanup has no page or navigation result.
    return response.noContent()
  }
}

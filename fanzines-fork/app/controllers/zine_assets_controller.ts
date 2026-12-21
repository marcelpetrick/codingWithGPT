import { inject } from '@adonisjs/core'
import ZineUploadService from '#services/zine_upload_service'
import type { HttpContext } from '@adonisjs/core/http'
import app from '@adonisjs/core/services/app'
import ImagePayload from '#fanzine/image_payload'
import InvalidZinePayloadException from '#exceptions/invalid_zine_payload_exception'
import ZinePolicy from '#policies/zine_policy'
import ZineAssetTransformer from '#transformers/zine_asset_transformer'
import { uploadZineAssetValidator } from '#validators/zine_asset'

export default class ZineAssetsController {
  @inject()
  async store(
    { auth, bouncer, i18n, request, serialize }: HttpContext,
    uploads: ZineUploadService
  ) {
    const user = auth.getUserOrFail()
    // flow-allow authorization.md: the create policy needs the validated account ID to reject a switched session.
    const payload = await request.validateUsing(uploadZineAssetValidator)
    const { file, expectedUserId, zineId, source } = payload
    await bouncer.with(ZinePolicy).authorize('create', expectedUserId)
    if (zineId) {
      const zine = await user.related('zines').query().where('id', zineId).firstOrFail()
      await bouncer.with(ZinePolicy).authorize('update', zine)
    }
    if (source) {
      const original = await user.related('zines').query().where('id', source.id).firstOrFail()
      await bouncer.with(ZinePolicy).authorize('update', original)
    }
    if (!file.tmpPath) {
      throw new InvalidZinePayloadException(i18n.t('zines.errors.uploadFailed'))
    }

    const image = await ImagePayload.fromAssetFile(file.tmpPath)
    const result = await uploads.reserve(user, image, payload, i18n)
    if (result.replay) await bouncer.with(ZinePolicy).authorize('view', result.replay)
    const { asset, created } = result
    if (created) {
      const posthog = await app.container.make('posthog')
      posthog?.capture({
        distinctId: String(user.id),
        event: 'zine_cloud_asset_uploaded',
        properties: {
          app: 'fanzines',
          surface: 'server',
          mime_type: asset.mimeType,
          bytes: asset.bytes,
        },
      })
    }

    return serialize(ZineAssetTransformer.transform(asset))
  }
}

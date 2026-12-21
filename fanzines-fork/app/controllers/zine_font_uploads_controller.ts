import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import FontPayload from '#font/font_payload'
import Zine from '#models/zine'
import ZineAsset from '#models/zine_asset'
import ZinePolicy from '#policies/zine_policy'
import FontUploadService from '#services/font_upload_service'
import { releaseZineFontsValidator, uploadZineFontValidator } from '#validators/zine_font_upload'

@inject()
export default class ZineFontUploadsController {
  constructor(private readonly uploads: FontUploadService) {}

  async store({ auth, bouncer, request, response }: HttpContext) {
    response.header('Cache-Control', 'private, no-store')
    // Keep unconfirmed, rejected and interrupted uploads off disk. The multipart
    // reporter enforces the request limit and supplies Vine's file size and type.
    const chunks: Buffer[] = []
    // Keep original part names because the parsed body can fold file[0] into file.
    const fileFields: string[] = []
    if (request.bodyType === 'multipart') {
      request.multipart.onFile('*', { deferValidations: true }, async (part, report) => {
        fileFields.push(part.name)
        const first = fileFields.length === 1
        for await (const chunk of part) {
          await report(chunk)
          if (first) chunks.push(chunk)
        }
      })
      await request.multipart.process()
    }
    // flow-allow authorization.md: the expected account must be validated before checking for a switched session.
    const payload = await request.validateUsing(uploadZineFontValidator, {
      data: { ...request.body(), fileFields },
    })
    await bouncer.with(ZinePolicy).authorize('create', payload.expectedUserId)
    // flow-allow flow-validation-layers: decode the binary only after Vine checks size and the account is authorized.
    const font = await FontPayload.fromBytes(Buffer.concat(chunks))
    font.assertPortable()
    await this.uploads.stage(auth.getUserOrFail(), font, payload.uploadSession)
    // flow-allow response.md: the editor needs a non-navigating acknowledgement before submitting the versioned document.
    return response.noContent()
  }

  async destroy({ auth, bouncer, params, request, response }: HttpContext) {
    // flow-allow authorization.md: a tab closing after an account switch must only clean up its original account.
    const { expectedUserId } = await request.validateUsing(releaseZineFontsValidator)
    await bouncer.with(ZinePolicy).authorize('create', expectedUserId)
    const user = auth.getUserOrFail()
    await ZineAsset.writeTransaction(async (trx) => {
      // The editor can reuse the creation key for later edits after a lost response.
      if (await Zine.findCreation(user, params.session, trx)) return
      await this.uploads.release(user.id, params.session, trx)
    })
    // flow-allow response.md: background cleanup must also work as the tab closes.
    return response.noContent()
  }
}

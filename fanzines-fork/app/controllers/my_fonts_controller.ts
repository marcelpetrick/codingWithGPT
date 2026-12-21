import { extname } from 'node:path'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import drive from '@adonisjs/drive/services/main'
import FontPayload from '#font/font_payload'
import FontFile from '#models/font_file'
import FontFilePolicy from '#policies/font_file_policy'
import FontUploadService from '#services/font_upload_service'
import FontFileTransformer from '#transformers/font_file_transformer'
import { libraryValidator, uploadFontValidator } from '#validators/my_font'

export default class MyFontsController {
  async index({ auth, bouncer, request, response, serialize }: HttpContext) {
    response.header('Cache-Control', 'private, no-store')
    // flow-allow authorization.md: validate the expected account before checking for a switched session.
    const {
      expectedUserId,
      page = 1,
      families,
      familyOf,
    } = await request.validateUsing(libraryValidator)
    await bouncer.with(FontFilePolicy).authorize('accessLibrary', expectedUserId)
    const userId = auth.getUserOrFail().id
    const query =
      families && familyOf === undefined
        ? FontFile.libraryFamilies(userId)
        : FontFile.library(userId, familyOf).orderBy('id', 'desc')
    const fonts = await query.paginate(page, 50)
    return serialize(FontFileTransformer.paginate(fonts.all(), fonts.getMeta()))
  }

  @inject()
  async store(
    { auth, bouncer, request, response, serialize }: HttpContext,
    uploads: FontUploadService
  ) {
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
    // flow-allow authorization.md: validate the expected account before checking for a switched session.
    const payload = await request.validateUsing(uploadFontValidator, {
      data: { ...request.body(), fileFields },
    })
    await bouncer.with(FontFilePolicy).authorize('accessLibrary', payload.expectedUserId)
    // flow-allow flow-validation-layers: parse binary data only after validating the multipart file and authorizing its owner.
    const font = await FontPayload.fromBytes(Buffer.concat(chunks))
    const result = await uploads.add(auth.getUserOrFail(), font, payload.notices)
    // flow-allow response.md: the editor handles conflicts in the open library without navigating away.
    if (result === 'conflict' || result === 'family' || result === 'storage') response.status(409)
    return serialize({ result })
  }

  async show({ auth, bouncer, params, response }: HttpContext) {
    response.header('Cache-Control', 'private, no-store')
    const font = await FontFile.library(auth.getUserOrFail().id)
      .where('id', params.id)
      .firstOrFail()
    await bouncer.with(FontFilePolicy).authorize('preview', font)
    response.header('X-Content-Type-Options', 'nosniff')
    response.header('Cross-Origin-Resource-Policy', 'same-origin')
    response.header('Content-Type', `font/${extname(font.storageKey).slice(1)}`)
    // flow-allow file-uploads.md: keep preview access bound to the current session on both private disks.
    return response.stream(await drive.use().getStream(font.storageKey))
  }
}

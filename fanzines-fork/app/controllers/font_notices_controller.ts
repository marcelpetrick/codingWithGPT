import type { HttpContext } from '@adonisjs/core/http'
import FontFile from '#models/font_file'
import FontFilePolicy from '#policies/font_file_policy'

export default class FontNoticesController {
  async show({ auth, bouncer, params, response, serialize }: HttpContext) {
    response.header('Cache-Control', 'private, no-store')
    const font = await FontFile.libraryFontWithNotices(auth.getUserOrFail().id, params.id)
    await bouncer.with(FontFilePolicy).authorize('preview', font)
    const notices: string | null = font.$extras.notices
    return serialize({ notices: notices ? [notices] : [] })
  }
}

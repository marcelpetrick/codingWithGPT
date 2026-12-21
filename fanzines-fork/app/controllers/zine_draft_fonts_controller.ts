import { extname } from 'node:path'
import type { HttpContext } from '@adonisjs/core/http'
import drive from '@adonisjs/drive/services/main'
import FontFile from '#models/font_file'
import Zine from '#models/zine'
import ZinePolicy from '#policies/zine_policy'

export default class ZineDraftFontsController {
  async show({ auth, bouncer, params, response, route }: HttpContext) {
    response.header('Cache-Control', 'private, no-store')
    // Only the admin.access route can preview another creator's draft. The editor
    // always uses the owner scope, including for administrators.
    const preview = route?.name === 'admin_zine_fonts.show'
    const drafts = preview ? Zine.query() : auth.getUserOrFail().related('zines').query()
    const zine = await drafts.select('id', 'userId').where('id', params.zine_id).firstOrFail()
    if (preview) response.header('X-Robots-Tag', 'noindex, nofollow')
    else await bouncer.with(ZinePolicy).authorize('view', zine)

    const font = await FontFile.forZine(zine).where('sha256', params.sha256).firstOrFail()
    response.header('X-Content-Type-Options', 'nosniff')
    response.header('Cross-Origin-Resource-Policy', 'same-origin')
    response.header('Content-Type', 'font/' + extname(font.storageKey).slice(1))
    // flow-allow file-uploads.md: keep the original private bytes behind the current session and document reference.
    return response.stream(await drive.use().getStream(font.storageKey))
  }
}

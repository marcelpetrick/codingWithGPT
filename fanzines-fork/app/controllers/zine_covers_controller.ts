import type { HttpContext } from '@adonisjs/core/http'
import ZineImage from '#fanzine/zine_image'
import ZinePolicy from '#policies/zine_policy'

export default class ZineCoversController {
  async show({ auth, bouncer, params, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const zine = await user.related('zines').query().where('id', params.id).firstOrFail()

    await bouncer.with(ZinePolicy).authorize('view', zine)

    if (!zine.coverKey) {
      return response.status(404)
    }

    return new ZineImage(zine.coverKey).servePrivateCover(response)
  }
}

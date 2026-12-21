import type { HttpContext } from '@adonisjs/core/http'
import ZinePolicy from '#policies/zine_policy'
import ZineTransformer from '#transformers/zine_transformer'
import { showZineCreationValidator } from '#validators/zine'

export default class ZineCreationsController {
  async show({ auth, bouncer, params, request, response, serialize }: HttpContext) {
    response.header('Cache-Control', 'private, no-store')
    const user = auth.getUserOrFail()
    // flow-allow authorization.md: the create policy needs the validated account ID to reject a switched session.
    const { expectedUserId } = await request.validateUsing(showZineCreationValidator)
    await bouncer.with(ZinePolicy).authorize('create', expectedUserId)

    const zine = await user
      .related('zines')
      .query()
      .where('handoffKey', params.key)
      .preload('publication')
      .first()
    if (!zine) return response.noContent()

    await bouncer.with(ZinePolicy).authorize('view', zine)
    return serialize(ZineTransformer.transform(zine, {}, false).useVariant('forSaveResult'))
  }
}

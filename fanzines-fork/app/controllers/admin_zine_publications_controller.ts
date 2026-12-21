import type { HttpContext } from '@adonisjs/core/http'
import ZinePublication from '#models/zine_publication'
import ZinePublicationTransformer from '#transformers/zine_publication_transformer'
import { listModerationPublicationsValidator } from '#validators/zine_moderation'
import { ZinePublicationStatus } from '#values/zine_publication_status'

export default class AdminZinePublicationsController {
  async index({ inertia, request, response }: HttpContext) {
    const {
      q = '',
      status = 'all',
      page = 1,
      perPage = 20,
    } = await request.validateUsing(listModerationPublicationsValidator)

    response.header('X-Robots-Tag', 'noindex, nofollow')
    response.header('Cache-Control', 'private, no-store')
    inertia.encryptHistory()

    return inertia.render('admin/zines/index', {
      publications: async () => {
        // Global touch: administrative moderation listing across all users' published zines,
        // protected at the route layer by middleware.authorize('admin.moderateZines').
        const query = ZinePublication.query()
          .withScopes((scopes) => scopes.withSnapshot())
          .preload('user')
          .if(q.length > 0, (builder) => {
            const escapedPrefix = q.replace(/[\\%_]/g, '\\$&')
            builder.where((sub) => {
              sub.where('publicId', q).orWhereRaw("title LIKE ? ESCAPE '\\'", [`${escapedPrefix}%`])
            })
          })
          .if(status === 'active' || status === 'taken_down', (builder) => {
            builder.where(
              'status',
              status === 'active' ? ZinePublicationStatus.ACTIVE : ZinePublicationStatus.TAKEN_DOWN
            )
          })
          .orderBy('published_at', 'desc')

        const paginator = await query.paginate(page, perPage)
        return ZinePublicationTransformer.paginate(paginator.all(), paginator.getMeta()).useVariant(
          'forModeration'
        )
      },
      filters: { q, status },
    })
  }
}

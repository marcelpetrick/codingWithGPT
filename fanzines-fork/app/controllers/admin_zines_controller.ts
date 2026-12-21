import type { HttpContext } from '@adonisjs/core/http'
import User from '#models/user'
import Zine from '#models/zine'
import ZineAsset from '#models/zine_asset'
import UserTransformer from '#transformers/user_transformer'
import ZineTransformer from '#transformers/zine_transformer'
import { listAdminZinesValidator } from '#validators/zine'

export default class AdminZinesController {
  async index({ inertia, request, response }: HttpContext) {
    const {
      q = '',
      status = 'all',
      userId,
      page = 1,
    } = await request.validateUsing(listAdminZinesValidator)
    response.header('X-Robots-Tag', 'noindex, nofollow')
    response.header('Cache-Control', 'private, no-store')
    inertia.encryptHistory()

    return inertia.render('admin/catalog/index', {
      filters: { q, status },
      owner: async () => {
        if (!userId) return null
        // Global lookup for the selected account, gated by admin.access.
        const user = await User.findOrFail(userId)
        return UserTransformer.transform(user).useVariant('forCatalog')
      },
      zines: async () => {
        // Global catalog for admin.access only. Leave both document blobs out of the list.
        const query = Zine.query()
          .select('id', 'userId', 'title', 'updatedAt', 'version')
          .unless(userId, (builder) => {
            builder.preload('user', (user) => user.select('id', 'fullName', 'email'))
          })
          .preload('publication', (publication) =>
            publication.select('zineId', 'status', 'publishedVersion')
          )
          .orderBy('updatedAt', 'desc')
          .orderBy('id', 'desc')

        if (userId) query.withScopes((scopes) => scopes.forUser(userId))
        if (q) {
          const pattern = `${q.replace(/[\\%_]/g, '\\$&')}%`
          query.where((search) => {
            search
              .whereRaw("title LIKE ? ESCAPE '\\'", [pattern])
              .orWhereIn(
                'userId',
                User.query().select('id').whereRaw("email LIKE ? ESCAPE '\\'", [pattern])
              )
          })
        }

        if (status !== 'all') query.withScopes((scopes) => scopes.publicationStatus(status))

        const zines = await query.paginate(page, 20)
        await Zine.loadAdminStorage(zines.all())
        return ZineTransformer.paginate(zines.all(), zines.getMeta()).useVariant('forAdmin')
      },
    })
  }

  async show({ inertia, params, response }: HttpContext) {
    response.header('X-Robots-Tag', 'noindex, nofollow')
    response.header('Cache-Control', 'private, no-store')
    inertia.encryptHistory()

    return inertia.render('admin/catalog/show', {
      zine: async () => {
        // Global read of the latest saved version, restricted to admin.access.
        const zine = await Zine.findOrFail(params.id)
        const urls = await ZineAsset.signedUrlsFor(zine)
        return ZineTransformer.transform(zine, urls).useVariant('forAdminReader')
      },
    })
  }
}

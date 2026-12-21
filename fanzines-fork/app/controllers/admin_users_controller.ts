import type { HttpContext } from '@adonisjs/core/http'
import ZineAsset from '#models/zine_asset'
import User from '#models/user'
import UserTransformer from '#transformers/user_transformer'
import { listAdminUsersValidator } from '#validators/user'

export default class AdminUsersController {
  async index({ inertia, request, response }: HttpContext) {
    const { q = '', page = 1 } = await request.validateUsing(listAdminUsersValidator)
    response.header('X-Robots-Tag', 'noindex, nofollow')
    response.header('Cache-Control', 'private, no-store')
    inertia.encryptHistory()

    return inertia.render('admin/users/index', {
      q,
      users: async () => {
        // Global directory and counts are restricted to admin.access at the route.
        const users = await User.query()
          .if(q, (query) => {
            const pattern = `${q.replace(/[\\%_]/g, '\\$&')}%`
            query.whereRaw("full_name LIKE ? ESCAPE '\\' OR email LIKE ? ESCAPE '\\'", [
              pattern,
              pattern,
            ])
          })
          .withCount('zines')
          .select('users.*', ZineAsset.adminStorageTotal())
          .preload('entitlement')
          .orderBy('createdAt', 'desc')
          .orderBy('id', 'desc')
          .paginate(page, 20)

        return UserTransformer.paginate(users.all(), users.getMeta()).useVariant('forAdmin')
      },
    })
  }
}

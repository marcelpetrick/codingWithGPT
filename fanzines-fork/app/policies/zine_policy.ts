import { allowGuest, BasePolicy } from '@adonisjs/bouncer'
import type { AuthorizerResponse } from '@adonisjs/bouncer/types'
import type User from '#models/user'
import type Zine from '#models/zine'
import type ZinePublication from '#models/zine_publication'
import { permissions } from '#start/permissions'

export default class ZinePolicy extends BasePolicy {
  create(user: User, expectedUserId?: number): AuthorizerResponse {
    return expectedUserId === undefined || user.id === expectedUserId
  }

  view(user: User, zine: Zine): AuthorizerResponse {
    return user.id === zine.userId
  }

  update(user: User, zine: Zine): AuthorizerResponse {
    return user.id === zine.userId
  }

  delete(user: User, zine: Zine): AuthorizerResponse {
    return user.id === zine.userId
  }

  publish(user: User, zine: Zine): AuthorizerResponse {
    return user.id === zine.userId
  }

  @allowGuest()
  async viewPublished(
    user: User | null,
    publication: ZinePublication
  ): Promise<AuthorizerResponse> {
    if (!publication.hasSnapshot()) return false
    if (publication.isPubliclyReadable()) return true
    if (!user) return false
    if (user.id === publication.userId) return true
    const access = await permissions.createAccessFor(user)
    return access.allows('admin.moderateZines')
  }

  async moderate(user: User, publication: ZinePublication): Promise<AuthorizerResponse> {
    if (!publication.hasSnapshot()) return false
    const access = await permissions.createAccessFor(user)
    return access.allows('admin.moderateZines')
  }
}

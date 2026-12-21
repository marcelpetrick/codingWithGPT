import { RoleSchema } from '#database/schema'
import { compose } from '@adonisjs/core/helpers'
import { withPermissions } from '@adonisplus/permissions'
import { permissions } from '#start/permissions'
import { Roles } from '#values/roles'

export default class Role extends compose(RoleSchema, withPermissions()) {
  static async ensureAdmin() {
    const admin = await Role.firstOrCreate({ name: Roles.ADMIN })
    await admin.syncPermissions(permissions.active())
    return admin
  }
}

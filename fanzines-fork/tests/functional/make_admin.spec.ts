import { test } from '@japa/runner'
import ace from '@adonisjs/core/services/ace'
import testUtils from '@adonisjs/core/services/test_utils'
import MakeAdmin from '#commands/make_admin'
import { UserFactory } from '#database/factories/user_factory'
import Role from '#models/role'
import User from '#models/user'
import { permissions } from '#start/permissions'
import { Roles } from '#values/roles'

test.group('Command users:make-admin', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(() => {
    ace.ui.switchMode('raw')
    return () => ace.ui.switchMode('normal')
  })

  test('grants the admin role and active permissions to an existing user', async ({
    assert,
    db,
  }) => {
    const user = await UserFactory.merge({ email: 'alice@example.com' }).create()

    const command = await ace.create(MakeAdmin, ['alice@example.com'])
    await command.exec()

    command.assertSucceeded()
    command.assertLogMatches(/Granted admin role to alice@example\.com/)

    await db.assertCount('roles', 1)
    await db.assertCount('user_roles', 1)

    const reloaded = await User.findOrFail(user.id)
    assert.isTrue(await reloaded.isAdmin())

    const access = await permissions.createAccessFor(reloaded)
    assert.isTrue(access.allows('admin.access'))
    assert.isTrue(access.allows('admin.moderateZines'))
  })

  test('is idempotent when the user is already an admin and syncs admin permissions', async ({
    assert,
    db,
  }) => {
    const staleAdminRole = await Role.create({
      name: Roles.ADMIN,
      permissions: [permissions.getKey('admin.access')],
    })
    const user = await UserFactory.merge({ email: 'existing-admin@example.com' }).create()
    await user.assignRole(staleAdminRole)

    const command = await ace.create(MakeAdmin, ['existing-admin@example.com'])
    await command.exec()

    command.assertSucceeded()
    command.assertLogMatches(/existing-admin@example\.com is already an admin/)

    await db.assertCount('user_roles', 1)

    const refreshedRole = await Role.findByOrFail('name', Roles.ADMIN)
    assert.deepEqual(refreshedRole.permissions, permissions.active())
  })

  test('fails with exit code 1 when no user exists with the given email', async ({ db }) => {
    const command = await ace.create(MakeAdmin, ['missing@example.com'])
    await command.exec()

    command.assertFailed()
    command.assertExitCode(1)
    command.assertLogMatches(/No user found with email missing@example\.com/)

    await db.assertCount('users', 0)
    await db.assertCount('roles', 0)
  })
})

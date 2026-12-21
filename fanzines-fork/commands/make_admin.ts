import { args, BaseCommand } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import { errors as vineErrors } from '@vinejs/vine'
import Role from '#models/role'
import User from '#models/user'
import { makeAdminValidator } from '#validators/user'

export default class MakeAdmin extends BaseCommand {
  static commandName = 'users:make-admin'
  static description = 'Grant the admin role to an existing user by email'
  static options: CommandOptions = { startApp: true }

  @args.string({ description: 'Email address of the user', required: false })
  declare email?: string

  async interact() {
    if (!this.email) {
      this.email = await this.prompt.ask('Enter the user email address')
    }
  }

  async run() {
    let payload: { email: string }

    try {
      payload = await makeAdminValidator.validate({ email: this.email })
    } catch (error) {
      if (error instanceof vineErrors.E_VALIDATION_ERROR) {
        const message = error.messages[0]?.message ?? 'Invalid email address'
        this.logger.error(message)
        this.exitCode = 1
        return
      }

      throw error
    }

    // Global touch: operator CLI command looks up a user by email to assign the admin role.
    const user = await User.findBy('email', payload.email)
    if (!user) {
      this.logger.error(`No user found with email ${payload.email}`)
      this.exitCode = 1
      return
    }

    const adminRole = await Role.ensureAdmin()

    if (await user.isAdmin()) {
      this.logger.info(`${user.email} is already an admin`)
      return
    }

    await user.assignRole(adminRole)
    this.logger.success(`Granted admin role to ${user.email}`)
  }
}

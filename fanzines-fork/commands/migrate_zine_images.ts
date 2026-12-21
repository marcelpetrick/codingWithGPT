import { inject } from '@adonisjs/core'
import { BaseCommand, flags } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import User from '#models/user'
import ZineImageMigrationService from '#services/zine_image_migration_service'

export default class MigrateZineImages extends BaseCommand {
  static commandName = 'zines:migrate-images'
  static description = 'Report the impact of counting images per fanzine (one JSON record per line)'
  static options: CommandOptions = { startApp: true }

  @flags.number({ description: 'Limit the operation to one account' })
  declare userId?: number

  @flags.boolean({
    description: 'Copy, verify and switch each library to independent image charges',
  })
  declare apply?: boolean

  @flags.boolean({
    description: 'Reverify copies and queue retired originals for pruning after grace',
  })
  declare retire?: boolean

  @inject()
  async run(migration: ZineImageMigrationService) {
    const summary = { accounts: 0, increased: 0, newlyOverLimit: 0, retired: 0, failed: 0 }
    let afterId = 0
    while (true) {
      // Global maintenance runs in account order, with an optional single-account rollout.
      const users = await User.query()
        .select('id')
        .if(this.userId !== undefined, (query) => query.where('id', this.userId!))
        .where('id', '>', afterId)
        .orderBy('id')
        .limit(50)
      if (!users.length) break
      for (const user of users) {
        afterId = user.id
        summary.accounts++
        try {
          const plan = await migration.assess(user)
          const { report } = plan
          const { currentBytes, projectedBytes, limitBytes } = report
          if (currentBytes < projectedBytes) summary.increased++
          if (currentBytes <= limitBytes && projectedBytes > limitBytes) summary.newlyOverLimit++
          this.logger.log(JSON.stringify(report))
          if (this.apply) await migration.migrate(plan)
          if (this.retire) {
            const retirement = this.apply ? await migration.assess(user) : plan
            for await (const count of migration.retire(retirement)) summary.retired += count
          }
        } catch (error) {
          summary.failed++
          this.logger.log(JSON.stringify({ userId: user.id, error: String(error) }))
        }
      }
    }
    if (this.userId !== undefined && !summary.accounts) {
      summary.failed++
      this.logger.log(JSON.stringify({ userId: this.userId, error: 'Account not found' }))
    }
    this.logger.log(JSON.stringify(summary))
    if (summary.failed) this.exitCode = 1
  }
}

import { getActiveTest } from '@japa/runner'
import drive from '@adonisjs/drive/services/main'
import type { DriveDisks } from '@adonisjs/drive/types'

export function useFakeDisk<Disk extends keyof DriveDisks = 'fs'>(disk: Disk = 'fs' as Disk) {
  const fake = drive.fake(disk)
  getActiveTest()!.cleanup(() => {
    drive.restore(disk)
  })
  return fake
}

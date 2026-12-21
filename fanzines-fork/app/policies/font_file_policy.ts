import type User from '#models/user'
import type FontFile from '#models/font_file'
import { BasePolicy } from '@adonisjs/bouncer'

export default class FontFilePolicy extends BasePolicy {
  accessLibrary(user: User, expectedUserId: number) {
    return user.id === expectedUserId
  }

  preview(user: User, font: FontFile) {
    return user.id === font.userId
  }
}

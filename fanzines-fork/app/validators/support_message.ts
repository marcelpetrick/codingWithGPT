import vine from '@vinejs/vine'
import { SUPPORT_SOURCES, SUPPORT_TOPICS } from '#values/support'

export const createSupportMessageValidator = vine.create({
  topic: vine.enum(SUPPORT_TOPICS),
  email: vine.string().trim().email().maxLength(254),
  name: vine.string().trim().maxLength(120).optional(),
  message: vine.string().trim().minLength(10).maxLength(4000),
  from: vine.enum(SUPPORT_SOURCES).optional(),
  website: vine.string().maxLength(200).optional(),
})

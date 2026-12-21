import vine from '@vinejs/vine'
import { MAX_MODERATION_REASON_LENGTH } from '#values/zine_limits'

export const listModerationPublicationsValidator = vine.create({
  q: vine.string().trim().maxLength(120).optional(),
  status: vine.enum(['all', 'active', 'taken_down'] as const).optional(),
  page: vine.number().positive().withoutDecimals().optional(),
  perPage: vine.number().range([1, 50]).withoutDecimals().optional(),
})

export const moderateZineValidator = vine.create({
  action: vine.enum(['take_down', 'restore'] as const),
  reason: vine.string().trim().maxLength(MAX_MODERATION_REASON_LENGTH).nullable().optional(),
})

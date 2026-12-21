import vine from '@vinejs/vine'
import type { Infer } from '@vinejs/vine/types'
import { ALLOWED_ASSET_EXTENSIONS, MAX_SINGLE_ASSET_BYTES } from '#values/zine_limits'

export const uploadZineAssetValidator = vine.create({
  expectedUserId: vine.number().positive().withoutDecimals().optional(),
  uploadSession: vine.string().uuid(),
  zineId: vine.number().positive().withoutDecimals().optional(),
  replacementVersion: vine.number().positive().withoutDecimals().optional(),
  source: vine
    .object({
      id: vine.number().positive().withoutDecimals(),
      editor: vine.string().uuid(),
    })
    .optional(),
  file: vine.file({
    size: MAX_SINGLE_ASSET_BYTES,
    extnames: ALLOWED_ASSET_EXTENSIONS,
  }),
})

export type ImageUpload = Infer<typeof uploadZineAssetValidator>

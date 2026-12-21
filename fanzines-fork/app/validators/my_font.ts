import vine from '@vinejs/vine'
import { MAX_FONT_BYTES } from '../../shared/fanzine/library_font.js'

export const libraryValidator = vine.create({
  page: vine.number().range([1, 1000000]).withoutDecimals().optional(),
  families: vine.boolean().optional(),
  familyOf: vine.number().positive().withoutDecimals().optional(),
  expectedUserId: vine.number().positive().withoutDecimals(),
})

export const uploadFontValidator = vine.create({
  expectedUserId: vine.number().positive().withoutDecimals(),
  packaging: vine.accepted(),
  notices: vine.string().trim().maxLength(64000).optional(),
  fileFields: vine.array(vine.literal('file')).fixedLength(1),
  file: vine.file({ size: MAX_FONT_BYTES, extnames: ['ttf', 'otf'] }),
})

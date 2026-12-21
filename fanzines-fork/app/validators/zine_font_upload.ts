import vine from '@vinejs/vine'
import { MAX_FONT_BYTES } from '../../shared/fanzine/library_font.js'

export const releaseZineFontsValidator = vine.create({
  expectedUserId: vine.number().positive().withoutDecimals(),
})

export const uploadZineFontValidator = vine.create({
  expectedUserId: vine.number().positive().withoutDecimals(),
  uploadSession: vine.string().uuid(),
  fileFields: vine.array(vine.literal('file')).fixedLength(1),
  file: vine.file({ size: `${MAX_FONT_BYTES}b`, extnames: ['ttf', 'otf'] }),
})

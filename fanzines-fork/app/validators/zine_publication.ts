import vine from '@vinejs/vine'
import {
  ALLOWED_COVER_EXTENSIONS,
  ALLOWED_OG_EXTENSIONS,
  MAX_AUTHOR_NAME_LENGTH,
  MAX_COVER_BYTES,
  MAX_DESCRIPTION_LENGTH,
  MAX_OG_IMAGE_BYTES,
  MAX_TITLE_LENGTH,
} from '#values/zine_limits'

export const unpublishZineValidator = vine.create({
  // Existing Unpublish requests may only target a live link.
  target: vine.enum(['live', 'previous'] as const).optional(),
  // Older clients only offered to disable the link. They cannot consent to removing the pages.
  confirmRemoval: vine.accepted(),
  expectedRevision: vine.number().positive().withoutDecimals(),
})

export const publishZineValidator = vine.create({
  expectedVersion: vine.number().positive().withoutDecimals(),
  expectedRevision: vine.number().min(0).withoutDecimals(),
  title: vine.string().trim().maxLength(MAX_TITLE_LENGTH).nullable().optional(),
  description: vine.string().trim().maxLength(MAX_DESCRIPTION_LENGTH).nullable().optional(),
  authorName: vine.string().trim().maxLength(MAX_AUTHOR_NAME_LENGTH).nullable().optional(),
  allowDownloadFanzine: vine.boolean().optional(),
  cover: vine
    .file({
      size: MAX_COVER_BYTES,
      extnames: ALLOWED_COVER_EXTENSIONS,
    })
    .optional(),
  ogImage: vine
    .file({
      size: MAX_OG_IMAGE_BYTES,
      extnames: ALLOWED_OG_EXTENSIONS,
    })
    .optional(),
})

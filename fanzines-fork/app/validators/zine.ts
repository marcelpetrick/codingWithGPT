import vine from '@vinejs/vine'
import { LOCALES } from '#values/locales'
import FanzineDocument from '#fanzine/fanzine_document'
import {
  ALLOWED_COVER_EXTENSIONS,
  MAX_COVER_BYTES,
  MAX_LOCALE_LENGTH,
  MAX_TITLE_LENGTH,
} from '#values/zine_limits'

const fanzineDocumentRule = vine.createRule((value, _options, field) => {
  try {
    const parsed = FanzineDocument.parse(value)
    const placed = new Set(parsed.referencedAssetIds())
    if (Object.keys(parsed.toValue().assets).some((hash) => !placed.has(hash))) {
      field.report('The document contains an unused image reference', 'fanzineDocument', field)
      return
    }
    field.mutate(parsed, field)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The zine document is invalid'
    field.report(message, 'fanzineDocument', field)
  }
})

const creationImagesRule = vine.createRule((value, _options, field) => {
  if (
    value instanceof FanzineDocument &&
    value.referencedAssetIds().length &&
    !field.parent.handoffKey &&
    !field.parent.uploadSession
  ) {
    field.report('Image uploads require a creation key', 'creationImages', field)
  }
})

const localeCodes = LOCALES.map(({ code }) => code)

export const listZinesValidator = vine.create({
  upgradeId: vine.string().uuid().optional(),
  page: vine.number().positive().withoutDecimals().optional(),
  perPage: vine.number().range([1, 50]).withoutDecimals().optional(),
})

export const zineLocaleValidator = vine.create({
  locale: vine.enum(localeCodes).optional(),
})

export const duplicateZineValidator = vine.create({
  locale: vine.enum(localeCodes).optional(),
  handoffKey: vine.string().uuid(),
  expectedVersion: vine.number().positive().withoutDecimals(),
})

export const showZineCreationValidator = vine.create({
  expectedUserId: vine.number().positive().withoutDecimals(),
})

export const createZineValidator = vine.create({
  expectedUserId: vine.number().positive().withoutDecimals().optional(),
  uploadSession: vine.string().uuid().optional(),
  handoffKey: vine
    .union([
      vine.union.if(
        (_value, field) => field.parent.uploadSession !== undefined,
        vine.string().sameAs('uploadSession')
      ),
      vine.union.else(vine.string().uuid()),
    ])
    .optional(),
  title: vine.string().trim().maxLength(MAX_TITLE_LENGTH).nullable().optional(),
  locale: vine.string().trim().maxLength(MAX_LOCALE_LENGTH).nullable().optional(),
  document: vine
    .any()
    .use(fanzineDocumentRule())
    .use(creationImagesRule())
    .transform((value) => value as FanzineDocument),
  cover: vine
    .file({
      size: MAX_COVER_BYTES,
      extnames: ALLOWED_COVER_EXTENSIONS,
    })
    .optional(),
})

export const updateZineValidator = vine.create({
  uploadSession: vine.string().uuid().optional(),
  expectedVersion: vine.number().positive().withoutDecimals().optional(),
  title: vine.string().trim().maxLength(MAX_TITLE_LENGTH).nullable().optional(),
  locale: vine.string().trim().maxLength(MAX_LOCALE_LENGTH).nullable().optional(),
  uiLocale: vine.enum(localeCodes).optional(),
  document: vine
    .any()
    .use(fanzineDocumentRule())
    .transform((value) => value as FanzineDocument)
    .optional(),
  cover: vine
    .file({
      size: MAX_COVER_BYTES,
      extnames: ALLOWED_COVER_EXTENSIONS,
    })
    .optional(),
})

export const listAdminZinesValidator = vine.create({
  q: vine.string().trim().maxLength(254).optional(),
  status: vine.enum(['all', 'draft', 'active', 'unpublished', 'taken_down'] as const).optional(),
  userId: vine.number().positive().withoutDecimals().optional(),
  page: vine.number().positive().withoutDecimals().optional(),
})

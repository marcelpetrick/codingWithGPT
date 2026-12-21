import {
  MAX_ZINE_DOCUMENT_ELEMENT_COUNT,
  MAX_ZINE_LOCALE_LENGTH,
  MAX_ZINE_TITLE_LENGTH,
} from '../../shared/fanzine/document.js'

export const FREE_MAX_ASSET_BYTES_PER_USER = 50 * 1024 * 1024
export const PRO_MAX_ASSET_BYTES_PER_USER = 1024 * 1024 * 1024
export const MAX_COVER_BYTES = 2 * 1024 * 1024
export const MAX_OG_IMAGE_BYTES = 2 * 1024 * 1024
export const MAX_ZINE_JSON_BYTES = 2 * 1024 * 1024
export const MAX_ZINE_ELEMENT_COUNT = MAX_ZINE_DOCUMENT_ELEMENT_COUNT
export const MAX_COVER_EDGE_PX = 1600
export const MAX_TITLE_LENGTH = MAX_ZINE_TITLE_LENGTH
export const MAX_LOCALE_LENGTH = MAX_ZINE_LOCALE_LENGTH
export const MAX_DESCRIPTION_LENGTH = 300
export const MAX_AUTHOR_NAME_LENGTH = 120
export const MAX_MODERATION_REASON_LENGTH = 500
export const DEFAULT_ORPHAN_GRACE_HOURS = 24

export {
  MAX_IMAGE_EDGE_PX,
  MAX_IMAGE_PIXELS,
  MAX_SINGLE_ASSET_BYTES,
} from '../../shared/fanzine/image_limits.js'
export {
  ALLOWED_ASSET_EXTENSIONS,
  ALLOWED_ASSET_MIME_TYPES,
} from '../../shared/fanzine/image_mime.js'
export type { AllowedAssetMimeType } from '../../types/fanzine.js'

export const ALLOWED_COVER_MIME_TYPES = ['image/webp', 'image/png'] as const
export const ALLOWED_COVER_EXTENSIONS = ['webp', 'png']

export const ALLOWED_OG_MIME_TYPES = ['image/png', 'image/jpeg'] as const
export const ALLOWED_OG_EXTENSIONS = ['png', 'jpg', 'jpeg']

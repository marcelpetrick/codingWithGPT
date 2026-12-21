import type {
  AllowedAssetMimeType,
  ParseZineDocumentOptions,
  ParsedZineDocument,
  ZineAssetRecord,
  ZineBaseDocumentElement,
  ZineDocumentElement,
  ZineDocumentErrorCode,
  ZineDocumentPage,
  ZineDocumentV1,
  ZineFormat,
  ZineImageFilter,
  ZinePageId,
  ZinePageStyle,
  ZinePageTexture,
  ZinePaperSize,
  ZinePatternKind,
  ZineShapeImageFill,
} from '../../types/fanzine.js'
import { ALLOWED_ASSET_MIME_TYPES, ASSET_EXT_TO_MIME } from './image_mime.js'

export const FANZINE_SCHEMA_VERSION = 1 as const

export const ZINE_FORMATS = ['mini-8'] as const
export const ZINE_PAPER_SIZES = ['a4'] as const

export const ZINE_PAGE_IDS = [
  'front-cover',
  'p1',
  'p2',
  'p3',
  'p4',
  'p5',
  'p6',
  'back-cover',
] as const

export const ZINE_PAGE_TEXTURES = ['none', 'paper-grain', 'newsprint', 'kraft'] as const
export const ZINE_IMAGE_FILTERS = ['none', 'bw', 'high-contrast', 'halftone', 'risograph'] as const
export const ZINE_PATTERN_KINDS = ['lined', 'dot-grid', 'square-grid'] as const

export const DEFAULT_ZINE_PAGE_STYLE: ZinePageStyle = {
  backgroundColor: '#ffffff',
  texture: 'none',
}
export const DEFAULT_ZINE_RISOGRAPH_COLOR = '#d22f3c'
export const ZINE_NO_PAINT = 'transparent'

export const ZINE_A4_W_MM = 297
export const ZINE_A4_H_MM = 210
export const ZINE_PAGE_W = 1000
export const ZINE_PAGE_H = ZINE_PAGE_W * (ZINE_A4_H_MM / 2 / (ZINE_A4_W_MM / 4))
const ZINE_PAGE_UNITS_TOLERANCE = 1

const ZINE_ASSET_REF_PREFIX = 'asset://'
export const ZINE_ASSET_REF_PATTERN = /^asset:\/\/([0-9a-f]{64})$/
export const ZINE_ASSET_PATH_PATTERN = /^assets\/([0-9a-f]{64})\.(png|jpg|jpeg|webp|gif|avif)$/

export const MAX_ZINE_TITLE_LENGTH = 200
export const MAX_ZINE_LOCALE_LENGTH = 10
const MAX_ZINE_ELEMENT_ID_LENGTH = 128
const MAX_ZINE_FONT_FAMILY_LENGTH = 120
const MAX_ZINE_TEXT_LENGTH = 50_000
const MAX_ZINE_FILENAME_LENGTH = 255
const MAX_ZINE_ELEMENT_COORD = 100_000
const MAX_ZINE_ELEMENT_SIZE = 20_000
const MAX_ZINE_PATTERN_SIZE = 5_000
const MAX_ZINE_PATTERN_SPACING = 5_000
const MAX_ZINE_FONT_SIZE = 2_000
const MAX_ZINE_LINE_HEIGHT = 20
const MAX_ZINE_STROKE_WIDTH = 1_000
export const MAX_ZINE_DOCUMENT_ELEMENT_COUNT = 1000

const HEX_COLOR_PATTERN = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i
export const SHA256_HEX_PATTERN = /^[0-9a-f]{64}$/

const ZINE_FORMAT_SET = new Set<string>(ZINE_FORMATS)
const ZINE_PAPER_SIZE_SET = new Set<string>(ZINE_PAPER_SIZES)
const PAGE_ID_SET = new Set<string>(ZINE_PAGE_IDS)
const PAGE_TEXTURE_SET = new Set<string>(ZINE_PAGE_TEXTURES)
const IMAGE_FILTER_SET = new Set<string>(ZINE_IMAGE_FILTERS)
const PATTERN_KIND_SET = new Set<string>(ZINE_PATTERN_KINDS)
const ALLOWED_MIME_SET = new Set<string>(ALLOWED_ASSET_MIME_TYPES)

export class ZineDocumentParseError extends Error {
  readonly code: ZineDocumentErrorCode

  constructor(code: ZineDocumentErrorCode, message: string) {
    super(message)
    this.name = 'ZineDocumentParseError'
    this.code = code
  }
}

export class ZineDocumentParser<TFont extends string = string> {
  readonly #options: ParseZineDocumentOptions<TFont>

  constructor(options: ParseZineDocumentOptions<TFont> = {}) {
    this.#options = options
  }

  static isPlainRecord(value: unknown): value is Record<string, unknown> {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false
    const proto = Object.getPrototypeOf(value)
    return proto === Object.prototype || proto === null
  }

  static formatAssetRef(assetId: string): string {
    return `${ZINE_ASSET_REF_PREFIX}${assetId}`
  }

  static parseAssetRef(src: string): string | null {
    return ZINE_ASSET_REF_PATTERN.exec(src)?.[1] ?? null
  }

  static sanitizeBasename(rawName?: unknown): string | undefined {
    if (typeof rawName !== 'string' || !rawName) return undefined
    const base = rawName.split(/[\\/]/).pop()?.trim() ?? ''
    if (!base) return undefined

    let cleaned = ''
    for (let i = 0; i < base.length && cleaned.length < MAX_ZINE_FILENAME_LENGTH; i++) {
      const code = base.charCodeAt(i)
      if (code >= 0x20 && code !== 0x7f) cleaned += base[i]
    }
    return cleaned || undefined
  }

  static parse<TFont extends string = string>(
    raw: unknown,
    options: ParseZineDocumentOptions<TFont> = {}
  ): ParsedZineDocument<TFont> {
    return new ZineDocumentParser(options).parse(raw)
  }

  #fail(message: string, code: ZineDocumentErrorCode = 'INVALID_DOCUMENT'): never {
    throw new ZineDocumentParseError(code, message)
  }

  parse(raw: unknown): ParsedZineDocument<TFont> {
    if (!this.#isPlainRecord(raw)) this.#fail('Zine document must be a JSON object')

    const version = raw.schemaVersion
    if (!Number.isInteger(version) || (version as number) < 1) {
      this.#fail('Unsupported zine schemaVersion')
    }
    if ((version as number) > FANZINE_SCHEMA_VERSION) {
      this.#fail(`Unsupported zine schemaVersion ${version}`, 'UNSUPPORTED_VERSION')
    }

    const format = raw.format
    if (typeof format !== 'string' || !ZINE_FORMAT_SET.has(format)) {
      this.#fail(`Unsupported zine format: ${String(format)}`, 'UNSUPPORTED_FORMAT')
    }

    const paperSize = raw.paperSize
    if (typeof paperSize !== 'string' || !ZINE_PAPER_SIZE_SET.has(paperSize)) {
      this.#fail(`Unsupported zine paperSize: ${String(paperSize)}`, 'UNSUPPORTED_FORMAT')
    }

    let pageUnits = { width: ZINE_PAGE_W, height: ZINE_PAGE_H }
    if (raw.pageUnits !== undefined) {
      if (
        !this.#isPlainRecord(raw.pageUnits) ||
        !this.#isPositiveNumber(raw.pageUnits.width) ||
        !this.#isPositiveNumber(raw.pageUnits.height)
      ) {
        this.#fail('Invalid pageUnits in zine document')
      }
      if (
        Math.abs(raw.pageUnits.width - ZINE_PAGE_W) > ZINE_PAGE_UNITS_TOLERANCE ||
        Math.abs(raw.pageUnits.height - ZINE_PAGE_H) > ZINE_PAGE_UNITS_TOLERANCE
      ) {
        this.#fail('Unsupported pageUnits dimensions', 'UNSUPPORTED_FORMAT')
      }
      pageUnits = { width: raw.pageUnits.width, height: raw.pageUnits.height }
    }

    const nowIso = new Date().toISOString()
    const rawMeta = this.#isPlainRecord(raw.metadata) ? raw.metadata : {}
    const rawLocale = typeof rawMeta.locale === 'string' ? rawMeta.locale.trim() : ''
    const metadata: ZineDocumentV1<TFont>['metadata'] = {
      title:
        typeof rawMeta.title === 'string'
          ? rawMeta.title.trim().slice(0, MAX_ZINE_TITLE_LENGTH)
          : '',
      createdAt:
        typeof rawMeta.createdAt === 'string' && rawMeta.createdAt ? rawMeta.createdAt : nowIso,
      updatedAt:
        typeof rawMeta.updatedAt === 'string' && rawMeta.updatedAt ? rawMeta.updatedAt : nowIso,
      ...(rawLocale.length > 0 && rawLocale.length <= MAX_ZINE_LOCALE_LENGTH
        ? { locale: rawLocale }
        : {}),
    }

    const rawPrint = this.#isPlainRecord(raw.print) ? raw.print : {}
    const print = {
      guides: typeof rawPrint.guides === 'boolean' ? rawPrint.guides : true,
      safeMargins: typeof rawPrint.safeMargins === 'boolean' ? rawPrint.safeMargins : true,
    }

    if (!Array.isArray(raw.pages)) this.#fail('Zine pages must be an array')

    const maxElementCount = this.#options.maxElementCount ?? MAX_ZINE_DOCUMENT_ELEMENT_COUNT
    const referencedAssetIds = new Set<string>()
    const parsedPagesById = new Map<ZinePageId, ZineDocumentPage<TFont>>()
    let totalElements = 0

    for (const rawPage of raw.pages) {
      if (
        !this.#isPlainRecord(rawPage) ||
        typeof rawPage.id !== 'string' ||
        !PAGE_ID_SET.has(rawPage.id)
      ) {
        this.#fail('Invalid page id in zine document')
      }

      const pageId = rawPage.id as ZinePageId
      if (parsedPagesById.has(pageId)) this.#fail(`Duplicate page id ${pageId}`)

      const style = this.#parsePageStyle(rawPage.style, pageId)
      if (!Array.isArray(rawPage.elements)) this.#fail(`Page ${pageId} elements must be an array`)

      const elements: ZineDocumentElement<TFont>[] = []
      for (const rawElement of rawPage.elements) {
        if (++totalElements > maxElementCount) {
          this.#fail(`Document exceeds maximum of ${maxElementCount} elements`)
        }
        elements.push(this.#parseElement(rawElement, referencedAssetIds))
      }
      parsedPagesById.set(pageId, { id: pageId, style, elements })
    }

    const pages: ZineDocumentPage<TFont>[] = ZINE_PAGE_IDS.map(
      (pageId) =>
        parsedPagesById.get(pageId) ?? {
          id: pageId,
          style: { ...DEFAULT_ZINE_PAGE_STYLE },
          elements: [],
        }
    )

    const filledPageCount = pages.filter(
      (page) =>
        page.elements.length > 0 ||
        page.style.backgroundColor !== DEFAULT_ZINE_PAGE_STYLE.backgroundColor ||
        page.style.texture !== DEFAULT_ZINE_PAGE_STYLE.texture
    ).length

    return {
      document: {
        schemaVersion: FANZINE_SCHEMA_VERSION,
        format: format as ZineFormat,
        paperSize: paperSize as ZinePaperSize,
        pageUnits,
        metadata,
        print,
        pages,
        assets: this.#parseAssetTable(raw.assets),
      },
      referencedAssetIds,
      elementCount: totalElements,
      filledPageCount,
    }
  }

  #isPlainRecord(value: unknown): value is Record<string, unknown> {
    return ZineDocumentParser.isPlainRecord(value)
  }

  #isFiniteNumber(value: unknown): value is number {
    return typeof value === 'number' && Number.isFinite(value)
  }

  #isPositiveNumber(value: unknown): value is number {
    return this.#isFiniteNumber(value) && value > 0
  }

  #isNonNegativeNumber(value: unknown): value is number {
    return this.#isFiniteNumber(value) && value >= 0
  }

  #parseHex(value: unknown): string | null {
    if (typeof value !== 'string') return null
    const trimmed = value.trim()
    if (!HEX_COLOR_PATTERN.test(trimmed)) return null
    if (trimmed.length === 4) {
      return `#${trimmed[1]}${trimmed[1]}${trimmed[2]}${trimmed[2]}${trimmed[3]}${trimmed[3]}`.toLowerCase()
    }
    return trimmed.toLowerCase()
  }

  #parsePaint(value: unknown, allowTransparent: boolean): string | null {
    if (typeof value !== 'string') return null
    return allowTransparent && value === ZINE_NO_PAINT ? ZINE_NO_PAINT : this.#parseHex(value)
  }

  #parseImageAssetFields(
    raw: Record<string, unknown>,
    referencedAssetIds: Set<string>,
    dimsError: string
  ): ZineShapeImageFill {
    if (typeof raw.src !== 'string') this.#fail('Image src must be a string')
    const assetId = ZineDocumentParser.parseAssetRef(raw.src)
    if (!assetId) this.#fail('Image src must be an asset://<sha256> reference')
    referencedAssetIds.add(assetId)

    if (!this.#isPositiveNumber(raw.naturalWidth) || !this.#isPositiveNumber(raw.naturalHeight)) {
      this.#fail(dimsError)
    }

    let filter: ZineImageFilter | undefined
    if (raw.filter !== undefined) {
      if (typeof raw.filter !== 'string') this.#fail('Invalid image filter')
      if (IMAGE_FILTER_SET.has(raw.filter)) {
        filter = raw.filter as ZineImageFilter
      } else {
        this.#options.onWarning?.({ code: 'UNKNOWN_FILTER', value: raw.filter })
        filter = 'none'
      }
    }

    let risographColor: string | undefined
    if (raw.risographColor !== undefined) {
      if (typeof raw.risographColor !== 'string') this.#fail('Invalid risographColor')
      risographColor = this.#parseHex(raw.risographColor) ?? DEFAULT_ZINE_RISOGRAPH_COLOR
    }

    const fileName = ZineDocumentParser.sanitizeBasename(raw.fileName)
    return {
      src: ZineDocumentParser.formatAssetRef(assetId),
      naturalWidth: raw.naturalWidth,
      naturalHeight: raw.naturalHeight,
      ...(fileName ? { fileName } : {}),
      ...(filter ? { filter } : {}),
      ...(risographColor ? { risographColor } : {}),
    }
  }

  #parsePageStyle(rawStyle: unknown, pageId: ZinePageId): ZinePageStyle {
    if (rawStyle === undefined) return { ...DEFAULT_ZINE_PAGE_STYLE }
    if (!this.#isPlainRecord(rawStyle)) this.#fail(`Invalid page style on ${pageId}`)

    const backgroundColor =
      rawStyle.backgroundColor === undefined
        ? DEFAULT_ZINE_PAGE_STYLE.backgroundColor
        : this.#parseHex(rawStyle.backgroundColor)
    if (!backgroundColor) this.#fail(`Invalid backgroundColor on ${pageId}`)

    let texture: ZinePageTexture = DEFAULT_ZINE_PAGE_STYLE.texture
    if (rawStyle.texture !== undefined) {
      if (typeof rawStyle.texture !== 'string') this.#fail(`Invalid texture on ${pageId}`)
      if (PAGE_TEXTURE_SET.has(rawStyle.texture)) {
        texture = rawStyle.texture as ZinePageTexture
      } else {
        this.#options.onWarning?.({ code: 'UNKNOWN_TEXTURE', value: rawStyle.texture })
      }
    }

    return { backgroundColor, texture }
  }

  #parseElement(raw: unknown, referencedAssetIds: Set<string>): ZineDocumentElement<TFont> {
    if (!this.#isPlainRecord(raw)) this.#fail('Page element must be an object')
    if (
      typeof raw.id !== 'string' ||
      raw.id.trim().length === 0 ||
      raw.id.length > MAX_ZINE_ELEMENT_ID_LENGTH
    ) {
      this.#fail('Element id must be a non-empty string')
    }

    if (
      !this.#isFiniteNumber(raw.x) ||
      !this.#isFiniteNumber(raw.y) ||
      !this.#isNonNegativeNumber(raw.width) ||
      !this.#isNonNegativeNumber(raw.height) ||
      !this.#isFiniteNumber(raw.rotation) ||
      !this.#isFiniteNumber(raw.opacity) ||
      Math.abs(raw.x) > MAX_ZINE_ELEMENT_COORD ||
      Math.abs(raw.y) > MAX_ZINE_ELEMENT_COORD ||
      raw.width > MAX_ZINE_ELEMENT_SIZE ||
      raw.height > MAX_ZINE_ELEMENT_SIZE
    ) {
      this.#fail(`Invalid geometry for element ${raw.id}`)
    }

    const base: ZineBaseDocumentElement = {
      id: raw.id,
      x: raw.x,
      y: raw.y,
      width: raw.width,
      height: raw.height,
      rotation: raw.rotation,
      opacity: Math.min(Math.max(raw.opacity, 0), 1),
    }

    switch (raw.type) {
      case 'text': {
        if (typeof raw.text !== 'string' || raw.text.length > MAX_ZINE_TEXT_LENGTH) {
          this.#fail(`Invalid text content on ${raw.id}`)
        }
        if (
          typeof raw.fontFamily !== 'string' ||
          raw.fontFamily.trim().length === 0 ||
          raw.fontFamily.length > MAX_ZINE_FONT_FAMILY_LENGTH
        ) {
          this.#fail(`Invalid fontFamily on ${raw.id}`)
        }
        if (
          !this.#isPositiveNumber(raw.fontSize) ||
          raw.fontSize > MAX_ZINE_FONT_SIZE ||
          !this.#isPositiveNumber(raw.lineHeight) ||
          raw.lineHeight > MAX_ZINE_LINE_HEIGHT
        ) {
          this.#fail(`Invalid font metrics on ${raw.id}`)
        }
        if (raw.fontStyle !== 'normal' && raw.fontStyle !== 'bold' && raw.fontStyle !== 'italic') {
          this.#fail(`Invalid fontStyle on ${raw.id}`)
        }
        if (raw.align !== 'left' && raw.align !== 'center' && raw.align !== 'right') {
          this.#fail(`Invalid align on ${raw.id}`)
        }
        const fill = this.#parsePaint(raw.fill, false)
        if (!fill) this.#fail(`Invalid text fill color on ${raw.id}`)

        const trimmedFont = raw.fontFamily.trim()
        const fontFamily = this.#options.resolveFontFamily
          ? this.#options.resolveFontFamily(trimmedFont)
          : (trimmedFont as TFont)

        return {
          ...base,
          type: 'text',
          text: raw.text,
          fontFamily,
          fontSize: raw.fontSize,
          fontStyle: raw.fontStyle,
          fill,
          align: raw.align,
          lineHeight: raw.lineHeight,
        }
      }

      case 'image':
        return {
          ...base,
          type: 'image',
          ...this.#parseImageAssetFields(
            raw,
            referencedAssetIds,
            `Invalid image dimensions on ${raw.id}`
          ),
        }

      case 'rect':
      case 'circle': {
        const fill = this.#parsePaint(raw.fill, true)
        const stroke = this.#parsePaint(raw.stroke, true)
        if (
          !fill ||
          !stroke ||
          !this.#isNonNegativeNumber(raw.strokeWidth) ||
          raw.strokeWidth > MAX_ZINE_STROKE_WIDTH
        ) {
          this.#fail(`Invalid shape paint on ${raw.id}`)
        }

        let fillImage: ZineShapeImageFill | undefined
        if (raw.fillImage !== undefined) {
          if (!this.#isPlainRecord(raw.fillImage)) this.#fail('Shape fillImage must be an object')
          fillImage = this.#parseImageAssetFields(
            raw.fillImage,
            referencedAssetIds,
            'Shape fillImage dimensions must be positive numbers'
          )
        }

        return {
          ...base,
          type: raw.type,
          fill,
          stroke,
          strokeWidth: raw.strokeWidth,
          ...(fillImage ? { fillImage } : {}),
        }
      }

      case 'line': {
        const stroke = this.#parsePaint(raw.stroke, false)
        if (
          !stroke ||
          !this.#isNonNegativeNumber(raw.strokeWidth) ||
          raw.strokeWidth > MAX_ZINE_STROKE_WIDTH
        ) {
          this.#fail(`Invalid line stroke on ${raw.id}`)
        }

        let dash: 'dashed' | 'dotted' | undefined
        if (raw.dash !== undefined) {
          if (raw.dash === 'dashed' || raw.dash === 'dotted') dash = raw.dash
          else if (typeof raw.dash === 'string') {
            this.#options.onWarning?.({ code: 'UNKNOWN_LINE_DASH', value: raw.dash })
          } else this.#fail(`Invalid line dash on ${raw.id}`)
        }

        return {
          ...base,
          type: 'line',
          stroke,
          strokeWidth: raw.strokeWidth,
          ...(dash ? { dash } : {}),
        }
      }

      case 'pattern': {
        if (typeof raw.pattern !== 'string' || !PATTERN_KIND_SET.has(raw.pattern)) {
          this.#fail(`Invalid pattern kind on ${raw.id}`)
        }
        if (base.width > MAX_ZINE_PATTERN_SIZE || base.height > MAX_ZINE_PATTERN_SIZE) {
          this.#fail(`Pattern dimensions exceed safe limit on ${raw.id}`)
        }
        const stroke = this.#parsePaint(raw.stroke, false)
        if (
          !stroke ||
          !this.#isPositiveNumber(raw.spacing) ||
          raw.spacing > MAX_ZINE_PATTERN_SPACING ||
          !this.#isNonNegativeNumber(raw.strokeWidth) ||
          raw.strokeWidth > MAX_ZINE_STROKE_WIDTH
        ) {
          this.#fail(`Invalid pattern geometry on ${raw.id}`)
        }

        return {
          ...base,
          type: 'pattern',
          pattern: raw.pattern as ZinePatternKind,
          spacing: raw.spacing,
          stroke,
          strokeWidth: raw.strokeWidth,
        }
      }

      default:
        this.#fail(`Unsupported element type on ${raw.id}`)
    }
  }

  #parseAssetTable(rawAssets: unknown): Record<string, ZineAssetRecord> {
    if (rawAssets === undefined) return {}
    if (!this.#isPlainRecord(rawAssets)) this.#fail('Zine assets must be an object')

    const assets: Record<string, ZineAssetRecord> = {}
    for (const [key, rawRecord] of Object.entries(rawAssets)) {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue
      if (!SHA256_HEX_PATTERN.test(key) || !this.#isPlainRecord(rawRecord)) {
        this.#fail(`Invalid asset table entry: ${key}`)
      }
      if (rawRecord.id !== key || typeof rawRecord.path !== 'string') {
        this.#fail(`Mismatched asset record for ${key}`)
      }
      const pathMatch = ZINE_ASSET_PATH_PATTERN.exec(rawRecord.path)
      if (!pathMatch || pathMatch[1] !== key) {
        this.#fail(`Invalid asset path for ${key}`, 'INVALID_ASSET')
      }
      if (typeof rawRecord.mimeType !== 'string' || !ALLOWED_MIME_SET.has(rawRecord.mimeType)) {
        this.#fail(`Unsupported asset MIME for ${key}`, 'INVALID_ASSET')
      }
      if (ASSET_EXT_TO_MIME[pathMatch[2]] !== rawRecord.mimeType) {
        this.#fail(`Asset extension/MIME mismatch for ${key}`, 'INVALID_ASSET')
      }
      if (!Number.isInteger(rawRecord.bytes) || (rawRecord.bytes as number) <= 0) {
        this.#fail(`Invalid asset byte size for ${key}`, 'INVALID_ASSET')
      }

      const fileName = ZineDocumentParser.sanitizeBasename(rawRecord.fileName)
      assets[key] = {
        id: key,
        path: rawRecord.path,
        mimeType: rawRecord.mimeType as AllowedAssetMimeType,
        bytes: rawRecord.bytes as number,
        ...(this.#isPositiveNumber(rawRecord.naturalWidth)
          ? { naturalWidth: rawRecord.naturalWidth }
          : {}),
        ...(this.#isPositiveNumber(rawRecord.naturalHeight)
          ? { naturalHeight: rawRecord.naturalHeight }
          : {}),
        ...(fileName ? { fileName } : {}),
      }
    }
    return assets
  }
}

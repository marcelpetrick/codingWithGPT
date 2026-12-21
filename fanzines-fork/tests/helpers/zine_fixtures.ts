import { createHash } from 'node:crypto'
import { crc32, deflateSync } from 'node:zlib'
import string from '@adonisjs/core/helpers/string'
import { urlFor } from '@adonisjs/core/services/url_builder'
import { DateTime } from 'luxon'
import { UserFactory } from '#database/factories/user_factory'
import User from '#models/user'
import Zine from '#models/zine'
import ZinePublication from '#models/zine_publication'
import { ZinePublicationStatus } from '#values/zine_publication_status'
import { ZineVisibility } from '#values/zine_visibility'
import { useFakeGoogleOAuth } from '#tests/helpers/fake_google_oauth'
import { createZipArchive } from '../../inertia/utils/zip.js'
import type { ZineDocumentV1 } from '../../types/fanzine.js'

export async function getXsrfHeader(browserContext: {
  cookies: () => Promise<Array<{ name: string; value: string }>>
}): Promise<Record<string, string>> {
  const cookies = await browserContext.cookies()
  const xsrf = cookies.find((cookie) => cookie.name === 'XSRF-TOKEN')
  return {
    Accept: 'application/json',
    ...(xsrf ? { 'X-XSRF-TOKEN': decodeURIComponent(xsrf.value) } : {}),
  }
}

// Valid 1x1 red PNG
export const TINY_PNG_BYTES = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
)

function pngChunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, 'ascii')
  const lengthBuf = Buffer.alloc(4)
  lengthBuf.writeUInt32BE(data.length, 0)
  const crcBuf = Buffer.alloc(4)
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])) >>> 0, 0)
  return Buffer.concat([lengthBuf, typeBuf, data, crcBuf])
}

// A valid private ancillary chunk keeps the fixture at an exact size after metadata removal.
export function sizedPng(mebibytes: number) {
  const png = createSolidPngBytes(25, 50, 75)
  const padding = pngChunk('paDd', Buffer.alloc(mebibytes * 1024 * 1024 - png.length - 12))
  return Buffer.concat([png.subarray(0, -12), padding, png.subarray(-12)])
}

export function createSolidPngBytes(r: number, g: number, b: number, width = 1): Buffer {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(1, 4)
  ihdr[8] = 8
  ihdr[9] = 2
  const row = Buffer.alloc(1 + width * 3)
  row.fill(Buffer.from([r, g, b]), 1)
  const idat = deflateSync(row)
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ])
}

// Minimal valid JPEG containing an APP1 EXIF segment ("Exif\0\0GPS_SECRET") before SOF0 (1x1)
export function createJpegWithExifBytes(): Uint8Array {
  const exifPayload = Buffer.from('Exif\0\0FAKE_GPS_COORDINATES_42', 'ascii')
  const app1Length = exifPayload.length + 2
  const app1 = Buffer.concat([
    Buffer.from([0xff, 0xe1, (app1Length >> 8) & 0xff, app1Length & 0xff]),
    exifPayload,
  ])

  // SOF0 1x1 baseline + SOS + EOI
  const sof0 = Buffer.from([
    0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x01, 0x00, 0x01, 0x01, 0x01, 0x11, 0x00,
  ])
  const sosAndData = Buffer.from([0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00, 0x00])
  const eoi = Buffer.from([0xff, 0xd9])

  return new Uint8Array(Buffer.concat([Buffer.from([0xff, 0xd8]), app1, sof0, sosAndData, eoi]))
}

export function createAvifBytes(dims?: { width: number; height: number }): Buffer {
  const buildBox = (type: string, body: Buffer) => {
    const header = Buffer.alloc(8)
    header.writeUInt32BE(8 + body.length, 0)
    header.write(type, 4, 4, 'ascii')
    return Buffer.concat([header, body])
  }

  const ftyp = buildBox('ftyp', Buffer.from('avif\0\0\0\0avifmif1', 'ascii'))
  if (!dims) {
    return ftyp
  }

  const ispeBody = Buffer.alloc(12)
  ispeBody.writeUInt32BE(dims.width, 4)
  ispeBody.writeUInt32BE(dims.height, 8)
  const ipco = buildBox('ipco', buildBox('ispe', ispeBody))
  const iprp = buildBox('iprp', ipco)
  const meta = buildBox('meta', Buffer.concat([Buffer.alloc(4), iprp]))
  return Buffer.concat([ftyp, meta])
}

export function createSampleZineDocument(
  options: {
    title?: string
    coverText?: string
    assetSha256?: string
  } = {}
): ZineDocumentV1 {
  const now = new Date().toISOString()
  const coverElements: ZineDocumentV1['pages'][number]['elements'] = [
    {
      id: 'title-1',
      type: 'text',
      text: options.coverText ?? 'Hello Zine',
      x: 40,
      y: 60,
      width: 400,
      height: 120,
      rotation: 0,
      opacity: 1,
      fontFamily: 'Anton',
      fontSize: 48,
      fontStyle: 'normal',
      fill: '#0b0a09',
      align: 'left',
      lineHeight: 1.2,
    },
  ]

  const assets: ZineDocumentV1['assets'] = {}
  if (options.assetSha256) {
    coverElements.push({
      id: 'img-1',
      type: 'image',
      src: `asset://${options.assetSha256}`,
      naturalWidth: 1,
      naturalHeight: 1,
      x: 50,
      y: 220,
      width: 200,
      height: 200,
      rotation: 0,
      opacity: 1,
    })
    assets[options.assetSha256] = {
      id: options.assetSha256,
      path: `assets/${options.assetSha256}.png`,
      mimeType: 'image/png',
      bytes: TINY_PNG_BYTES.byteLength,
      naturalWidth: 1,
      naturalHeight: 1,
    }
  }

  return {
    schemaVersion: 1,
    format: 'mini-8',
    paperSize: 'a4',
    pageUnits: { width: 1000, height: 1000 * (105 / 74.25) },
    metadata: {
      title: options.title ?? 'Test Zine',
      createdAt: now,
      updatedAt: now,
      locale: 'en',
    },
    print: { guides: true, safeMargins: true },
    pages: [
      {
        id: 'front-cover',
        style: { backgroundColor: '#ffffff', texture: 'none' },
        elements: coverElements,
      },
      { id: 'p1', style: { backgroundColor: '#ffffff', texture: 'none' }, elements: [] },
      { id: 'p2', style: { backgroundColor: '#ffffff', texture: 'none' }, elements: [] },
      { id: 'p3', style: { backgroundColor: '#ffffff', texture: 'none' }, elements: [] },
      { id: 'p4', style: { backgroundColor: '#ffffff', texture: 'none' }, elements: [] },
      { id: 'p5', style: { backgroundColor: '#ffffff', texture: 'none' }, elements: [] },
      { id: 'p6', style: { backgroundColor: '#ffffff', texture: 'none' }, elements: [] },
      { id: 'back-cover', style: { backgroundColor: '#ffffff', texture: 'none' }, elements: [] },
    ],
    assets,
  }
}

export async function setupPublishedZine(
  options: {
    title?: string
    coverText?: string
    guides?: boolean
    safeMargins?: boolean
    locale?: string
    allowDownloadFanzine?: boolean
  } = {}
) {
  const title = options.title ?? 'Printable Zine'
  const locale = options.locale ?? 'en'
  const document = createSampleZineDocument({
    title,
    coverText: options.coverText ?? 'Print Me',
  })
  document.print.guides = options.guides ?? true
  document.print.safeMargins = options.safeMargins ?? true

  const author = await UserFactory.merge({ fullName: 'Ada Ink' }).create()
  const zine = await Zine.create({
    userId: author.id,
    title,
    locale,
    schemaVersion: document.schemaVersion,
    format: document.format,
    paperSize: document.paperSize,
    document,
    elementCount: 1,
    filledPageCount: 1,
    version: 1,
  })
  const publication = await ZinePublication.create({
    zineId: zine.id,
    userId: author.id,
    publicId: string.random(22),
    status: ZinePublicationStatus.ACTIVE,
    visibility: ZineVisibility.UNLISTED,
    title,
    authorName: author.fullName,
    locale,
    document,
    allowDownloadFanzine: options.allowDownloadFanzine ?? false,
    publishedVersion: 1,
    publishedAt: DateTime.now(),
  })

  return { author, zine, publication }
}

export async function signInTestUser(baseOrigin: string, email: string) {
  useFakeGoogleOAuth({
    user: {
      id: `google-${email}`,
      name: 'Zine Maker',
      email,
      emailVerificationState: 'verified',
    },
  })

  const loginRes = await fetch(
    `${baseOrigin}${urlFor('social_auth.callback', { provider: 'google' })}`,
    { redirect: 'manual' }
  )

  const cookieJar = new Map<string, string>()
  for (const raw of loginRes.headers.getSetCookie()) {
    const [pair] = raw.split(';')
    const eq = pair.indexOf('=')
    if (eq > 0) {
      cookieJar.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim())
    }
  }

  const xsrf = cookieJar.get('XSRF-TOKEN')
  const headers: Record<string, string> = {
    Accept: 'application/json',
    Cookie: [...cookieJar.entries()].map(([k, v]) => `${k}=${v}`).join('; '),
    ...(xsrf ? { 'X-XSRF-TOKEN': decodeURIComponent(xsrf) } : {}),
  }

  const user = await User.findByOrFail('email', email)
  return { user, headers }
}

export async function createDraftZineForUser(
  user: User,
  title: string,
  options: { locale?: string | null } = {}
) {
  const locale = options.locale === undefined ? 'en' : options.locale
  const document = createSampleZineDocument({ title })
  return Zine.create({
    userId: user.id,
    title,
    locale,
    schemaVersion: document.schemaVersion,
    format: document.format,
    paperSize: document.paperSize,
    document,
    elementCount: 1,
    filledPageCount: 1,
    version: 1,
  })
}

export function createPhotoFanzine(png: Buffer, ...more: Buffer[]) {
  const document = createSampleZineDocument({ title: 'Photos' })
  const photos = [png, ...more].map((data, index) => {
    const assetSha256 = createHash('sha256').update(data).digest('hex')
    const sample = createSampleZineDocument({ assetSha256 })
    const asset = sample.assets[assetSha256]
    document.assets[assetSha256] = { ...asset, bytes: data.length }
    document.pages[0].elements.push({ ...sample.pages[0].elements[1], id: `img-${index + 1}` })
    return { name: asset.path, data }
  })
  const manifest = {
    containerVersion: 1,
    schemaVersion: 1,
    title: 'Photos',
    assetCount: photos.length,
    elementCount: photos.length + 1,
  }
  const bytes = createZipArchive([
    { name: 'manifest.json', data: Buffer.from(JSON.stringify(manifest)) },
    { name: 'zine.json', data: Buffer.from(JSON.stringify(document)) },
    ...photos,
  ])
  return {
    name: 'photos.fanzine',
    mimeType: 'application/vnd.fanzines+zip',
    buffer: Buffer.from(bytes),
  }
}

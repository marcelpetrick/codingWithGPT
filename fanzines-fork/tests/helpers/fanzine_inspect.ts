import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { crc32, inflateRawSync } from 'node:zlib'
import { createZipArchive } from '../../inertia/utils/zip.js'
import { parseZipArchive } from '#tests/helpers/zip_inspect'
import type { InspectedFanzineArchive } from '#tests/helpers/types'

function extractEntryBytes(entry: { compressionMethod: number; data: Uint8Array }): Uint8Array {
  if (entry.compressionMethod === 0) {
    return entry.data
  }
  if (entry.compressionMethod === 8) {
    const inflated = inflateRawSync(entry.data)
    return new Uint8Array(inflated.buffer, inflated.byteOffset, inflated.byteLength)
  }
  throw new Error(`Unsupported compression method: ${entry.compressionMethod}`)
}

export function inspectFanzineArchive(filePath: string): InspectedFanzineArchive {
  const raw = readFileSync(filePath)
  const rawBytes = new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength)
  const entries = parseZipArchive(rawBytes)

  const extracted = entries.map((entry) => {
    const data = extractEntryBytes(entry)
    return {
      name: entry.name,
      data,
      crcValid: crc32(data) === entry.crc32,
    }
  })

  const decoded = new Map(extracted.map((item) => [item.name, item.data]))
  const allCrcsValid = extracted.every((item) => item.crcValid)

  const manifestBytes = decoded.get('manifest.json')
  const zineBytes = decoded.get('zine.json')
  if (!manifestBytes || !zineBytes) {
    throw new Error('Archive missing manifest.json or zine.json')
  }

  const manifest = JSON.parse(new TextDecoder().decode(manifestBytes))
  const document = JSON.parse(new TextDecoder().decode(zineBytes))

  const assetPaths = Array.from(decoded.keys())
    .filter((name) => name.startsWith('assets/'))
    .sort()
  const previewPath =
    Array.from(decoded.keys()).find((name) => name.startsWith('preview/cover.')) ?? null

  const assetEntries = Object.entries(document.assets as Record<string, { path: string }>)
  const allHashesValid = assetEntries.every(([assetId, meta]) => {
    const assetBytes = decoded.get(meta.path)
    if (!assetBytes) return false
    return createHash('sha256').update(assetBytes).digest('hex') === assetId
  })

  return {
    manifest,
    document,
    assetPaths,
    previewPath,
    allCrcsValid,
    allHashesValid,
  }
}

export function createMinimalFanzineArchiveBytes(options: {
  title: string
  coverText: string
  guides?: boolean
  backgroundColor?: string
  fontFamily?: string
  previewPngBytes?: Uint8Array
}): number[] {
  const nowIso = '2026-06-01T00:00:00.000Z'
  const previewPath = options.previewPngBytes ? 'preview/cover.png' : null
  const manifest = {
    containerVersion: 1,
    schemaVersion: 1,
    type: 'application/vnd.fanzines+zip',
    app: { name: 'fanzines.app' },
    entry: 'zine.json',
    preview: previewPath,
    title: options.title,
    format: 'mini-8',
    paperSize: 'a4',
    pageCount: 8,
    elementCount: 1,
    assetCount: 0,
    createdAt: nowIso,
    updatedAt: nowIso,
  }
  const pageIds = ['front-cover', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'back-cover']
  const document = {
    schemaVersion: 1,
    format: 'mini-8',
    paperSize: 'a4',
    pageUnits: { width: 1000, height: 1414.141414141414 },
    metadata: { title: options.title, createdAt: nowIso, updatedAt: nowIso },
    print: { guides: options.guides ?? true, safeMargins: true },
    pages: pageIds.map((id) => ({
      id,
      style: { backgroundColor: options.backgroundColor ?? '#ffffff', texture: 'none' },
      elements:
        id === 'front-cover'
          ? [
              {
                id: 'launched-text',
                type: 'text',
                x: 150,
                y: 226,
                width: 700,
                height: 180,
                rotation: 0,
                opacity: 1,
                text: options.coverText,
                fontFamily: options.fontFamily ?? 'Outfit',
                fontSize: 64,
                fontStyle: 'bold',
                fill: '#0b0a09',
                align: 'left',
                lineHeight: 1.2,
              },
            ]
          : [],
    })),
    assets: {},
  }

  const encoder = new TextEncoder()
  const files = [
    { name: 'manifest.json', data: encoder.encode(JSON.stringify(manifest)) },
    { name: 'zine.json', data: encoder.encode(JSON.stringify(document)) },
    ...(options.previewPngBytes
      ? [{ name: 'preview/cover.png', data: options.previewPngBytes }]
      : []),
  ]

  return Array.from(createZipArchive(files))
}

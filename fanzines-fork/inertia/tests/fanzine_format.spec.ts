import { readFileSync } from 'node:fs'
import { test } from '@japa/runner'
import {
  DEFAULT_PAGE_STYLE,
  PAGE_IDS,
  type PageId,
  type PageStyle,
  type ZineElement,
  type ZineState,
} from '../types/zine.js'
import {
  FANZINE_CONTAINER_VERSION,
  FANZINE_MIME_TYPE,
  FANZINE_SCHEMA_VERSION,
  MAX_FANZINE_ELEMENT_COUNT,
  MAX_FANZINE_ENTRY_COUNT,
} from '../types/fanzine_file.js'
import {
  FanzineFileError,
  assertArchiveFits,
  buildFanzineFilename,
  buildZineDocumentFromState,
  buildZineFilename,
  detectImageMime,
  hasNonDefaultJpegOrientation,
  hydrateZineDocumentToState,
  isFanzineFile,
  migrateZineDocument,
  packFanzineArchive,
  serializeZineStateToDocument,
  unpackFanzineArchive,
} from '../utils/fanzine_format.js'
import { sha256Hex } from '../utils/sha256.js'
import { createZipArchive, readZipArchive } from '../utils/zip.js'

const textEncoder = new TextEncoder()
const textDecoder = new TextDecoder()

const FIXTURE_PNG = new Uint8Array(
  readFileSync(new URL('../../tests/fixtures/blue-600x300.png', import.meta.url))
)
const STARTER_WEBP = new Uint8Array(
  readFileSync(new URL('../../public/images/templates/photo-sunlit.webp', import.meta.url))
)

// Minimal synthetic magic headers for format sniffing checks
const FAKE_JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1])
const FAKE_GIF = textEncoder.encode('GIF89a\x01\x00\x01\x00\x00\x00')
const FAKE_AVIF = new Uint8Array([
  0, 0, 0, 20, 0x66, 0x74, 0x79, 0x70, 0x61, 0x76, 0x69, 0x66, 0, 0, 0, 0, 0x6d, 0x69, 0x66, 0x31,
])

function createRichZineState(): ZineState {
  const pageElementIds = PAGE_IDS.reduce(
    (acc, pageId) => {
      acc[pageId] = []
      return acc
    },
    {} as Record<PageId, string[]>
  )
  const pageStyles = PAGE_IDS.reduce(
    (acc, pageId) => {
      acc[pageId] = { ...DEFAULT_PAGE_STYLE }
      return acc
    },
    {} as Record<PageId, PageStyle>
  )

  pageStyles['front-cover'] = { backgroundColor: '#141210', texture: 'paper-grain' }
  pageStyles.p1 = { backgroundColor: '#ebe5d8', texture: 'newsprint' }
  pageStyles.p2 = { backgroundColor: '#dfcfb8', texture: 'kraft' }

  const elements: Record<string, ZineElement> = {
    'el-cover-title': {
      id: 'el-cover-title',
      pageId: 'front-cover',
      type: 'text',
      x: 80,
      y: 120,
      width: 840,
      height: 220,
      rotation: -2.5,
      opacity: 0.95,
      text: 'Issue #01 — Risograph Nights',
      fontFamily: 'Bricolage Grotesque',
      fontSize: 72,
      fontStyle: 'bold',
      fill: '#e9ff5c',
      align: 'center',
      lineHeight: 1.1,
    },
    'el-cover-photo': {
      id: 'el-cover-photo',
      pageId: 'front-cover',
      type: 'image',
      x: 100,
      y: 400,
      width: 800,
      height: 400,
      rotation: 0,
      opacity: 1,
      src: 'blob:https://fanzines.app/user-photo-1',
      fileName: 'blue-600x300.png',
      naturalWidth: 600,
      naturalHeight: 300,
      filter: 'risograph',
      risographColor: '#1f57c3',
    },
    'el-p1-rect-fill': {
      id: 'el-p1-rect-fill',
      pageId: 'p1',
      type: 'rect',
      x: 60,
      y: 80,
      width: 500,
      height: 500,
      rotation: 4,
      opacity: 0.9,
      fill: 'transparent',
      stroke: '#0b0a09',
      strokeWidth: 8,
      // Intentionally shares identical bytes with el-cover-photo to test SHA-256 deduplication.
      fillImage: {
        src: 'blob:https://fanzines.app/user-photo-duplicate',
        fileName: 'copy.png',
        naturalWidth: 600,
        naturalHeight: 300,
        filter: 'halftone',
      },
    },
    'el-p2-circle-starter': {
      id: 'el-p2-circle-starter',
      pageId: 'p2',
      type: 'circle',
      x: 200,
      y: 250,
      width: 600,
      height: 600,
      rotation: 0,
      opacity: 1,
      fill: 'transparent',
      stroke: 'transparent',
      strokeWidth: 0,
      fillImage: {
        src: '/images/templates/photo-sunlit.webp',
        fileName: 'photo-sunlit.webp',
        naturalWidth: 480,
        naturalHeight: 640,
        filter: 'bw',
      },
    },
    'el-p3-line': {
      id: 'el-p3-line',
      pageId: 'p3',
      type: 'line',
      x: 100,
      y: 500,
      width: 750,
      height: 0,
      rotation: 12,
      opacity: 1,
      stroke: '#d25a36',
      strokeWidth: 6,
      dash: 'dashed',
    },
    'el-p4-pattern': {
      id: 'el-p4-pattern',
      pageId: 'p4',
      type: 'pattern',
      x: 100,
      y: 120,
      width: 800,
      height: 1100,
      rotation: 0,
      opacity: 0.85,
      pattern: 'dot-grid',
      spacing: 65,
      stroke: '#9c968b',
      strokeWidth: 10,
    },
  }

  pageElementIds['front-cover'] = ['el-cover-photo', 'el-cover-title']
  pageElementIds.p1 = ['el-p1-rect-fill']
  pageElementIds.p2 = ['el-p2-circle-starter']
  pageElementIds.p3 = ['el-p3-line']
  pageElementIds.p4 = ['el-p4-pattern']

  return {
    // Ephemeral UI state that must NOT leak into zine.json
    selectedPageId: 'p3',
    selectedElementId: 'el-p3-line',
    previewGuides: false,
    // Serializable print & document state
    exportGuides: false,
    exportSafeMargins: true,
    documentMeta: {
      title: 'Risograph Nights #1',
      createdAt: '2026-06-15T10:30:00.000Z',
    },
    elements,
    pageElementIds,
    pageStyles,
  }
}

async function resolveFixtureAsset(src: string): Promise<Uint8Array<ArrayBuffer>> {
  if (src.includes('user-photo')) {
    return FIXTURE_PNG
  }
  if (src === '/images/templates/photo-sunlit.webp') {
    return STARTER_WEBP
  }
  throw new Error(`Unexpected test asset src: ${src}`)
}

test.group('fanzine_format', () => {
  test('the archive entry limit counts the cover preview alongside both JSON files', async ({
    assert,
  }) => {
    const state = createRichZineState()
    const image = state.elements['el-cover-photo']
    if (image.type !== 'image') throw new Error('Missing cover photo')
    // Two distinct images and the two JSON files are already in the fixture.
    for (let index = 0; index < MAX_FANZINE_ENTRY_COUNT - 4; index++) {
      const id = 'copy-' + index
      state.elements[id] = { ...image, id, src: id }
      state.pageElementIds['front-cover'].push(id)
    }
    const pkg = await serializeZineStateToDocument(state, async (src) => {
      if (!src.startsWith('copy-')) return resolveFixtureAsset(src)
      // Separate originals are deduplicated by content, not by URL.
      return new Uint8Array([...FIXTURE_PNG, ...textEncoder.encode(src)])
    })
    await assertArchiveFits(pkg)
    pkg.preview = { path: 'preview/cover.png', mimeType: 'image/png', bytes: FIXTURE_PNG }
    pkg.manifest.preview = pkg.preview.path
    await assert.rejects(() => assertArchiveFits(pkg), /too many entries/)
  })

  test('detects allowed raster image MIME types by magic bytes and rejects SVG/text', ({
    assert,
  }) => {
    assert.equal(detectImageMime(FIXTURE_PNG), 'image/png')
    assert.equal(detectImageMime(STARTER_WEBP), 'image/webp')
    assert.equal(detectImageMime(FAKE_JPEG), 'image/jpeg')
    assert.equal(detectImageMime(FAKE_GIF), 'image/gif')
    assert.equal(detectImageMime(FAKE_AVIF), 'image/avif')
    assert.isNull(
      detectImageMime(textEncoder.encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))
    )
    assert.isNull(detectImageMime(textEncoder.encode('plain text file')))
  })

  test('builds clean .fanzine filenames and identifies .fanzine files', ({ assert }) => {
    assert.equal(buildFanzineFilename('Edición Especial #01!'), 'edicion-especial-01.fanzine')
    assert.equal(buildFanzineFilename('   '), 'fanzine.fanzine')
    assert.isTrue(isFanzineFile({ name: 'summer.fanzine', type: '' }))
    assert.isTrue(isFanzineFile({ name: 'SUMMER.FANZINE', type: 'application/octet-stream' }))
    assert.isTrue(isFanzineFile({ name: 'untitled', type: FANZINE_MIME_TYPE }))
    assert.isFalse(isFanzineFile({ name: 'photo.png', type: 'image/png' }))
  })

  test('normalizes zine filenames for {label}')
    .with([
      {
        label: 'normal title (.pdf)',
        title: 'Summer Zine 2026',
        ext: '.pdf' as const,
        expected: 'summer-zine-2026.pdf',
      },
      {
        label: 'accented title with punctuation (.pdf)',
        title: 'Álbum!',
        ext: '.pdf' as const,
        expected: 'album.pdf',
      },
      {
        label: 'accented Latin title (.pdf)',
        title: 'Été',
        ext: '.pdf' as const,
        expected: 'ete.pdf',
      },
      {
        label: 'non-Latin title (.pdf)',
        title: '你好',
        ext: '.pdf' as const,
        expected: 'fanzine.pdf',
      },
      {
        label: 'emoji-only title (.pdf)',
        title: '🎨',
        ext: '.pdf' as const,
        expected: 'fanzine.pdf',
      },
      {
        label: 'punctuation-only title (.pdf)',
        title: '---',
        ext: '.pdf' as const,
        expected: 'fanzine.pdf',
      },
      {
        label: 'empty title (.pdf)',
        title: '   ',
        ext: '.pdf' as const,
        expected: 'fanzine.pdf',
      },
      {
        label: 'null title (.pdf)',
        title: null,
        ext: '.pdf' as const,
        expected: 'fanzine.pdf',
      },
      {
        label: 'accented title with punctuation (.fanzine)',
        title: 'Álbum!',
        ext: '.fanzine' as const,
        expected: 'album.fanzine',
      },
      {
        label: 'non-Latin title (.fanzine)',
        title: '你好',
        ext: '.fanzine' as const,
        expected: 'fanzine.fanzine',
      },
      {
        label: 'emoji-only title (.fanzine)',
        title: '🎨',
        ext: '.fanzine' as const,
        expected: 'fanzine.fanzine',
      },
      {
        label: 'punctuation-only title (.fanzine)',
        title: '---',
        ext: '.fanzine' as const,
        expected: 'fanzine.fanzine',
      },
      {
        label: 'long title truncated on a separator (.pdf)',
        title: `${'a'.repeat(63)} b`,
        ext: '.pdf' as const,
        expected: `${'a'.repeat(63)}.pdf`,
      },
    ])
    .run(({ assert }, { title, ext, expected }) => {
      assert.equal(buildZineFilename(title, ext), expected)
    })

  test('round-trips a full zine with deduplicated assets, bundled starters, preview, and no UI state', async ({
    assert,
  }) => {
    const state = createRichZineState()
    const pkg = await serializeZineStateToDocument(state, resolveFixtureAsset, {
      locale: 'en',
      updatedAt: '2026-06-16T12:00:00.000Z',
      preview: {
        path: 'preview/cover.webp',
        mimeType: 'image/webp',
        bytes: STARTER_WEBP,
      },
    })

    // Two distinct unique images (user PNG deduplicated across 2 elements + 1 starter WebP)
    assert.equal(pkg.assets.size, 2)
    assert.equal(pkg.manifest.containerVersion, FANZINE_CONTAINER_VERSION)
    assert.equal(pkg.manifest.schemaVersion, FANZINE_SCHEMA_VERSION)
    assert.equal(pkg.manifest.assetCount, 2)
    assert.equal(pkg.manifest.elementCount, 6)
    assert.equal(pkg.manifest.preview, 'preview/cover.webp')

    const archiveBytes = await packFanzineArchive(pkg)

    // Verify zine.json excludes ephemeral UI state keys
    const rawZipEntries = await readZipArchive(archiveBytes)
    const rawZineJson = rawZipEntries.find((e) => e.name === 'zine.json')
    assert.isDefined(rawZineJson)
    const parsedRawDoc = JSON.parse(textDecoder.decode(rawZineJson!.data))
    assert.notProperty(parsedRawDoc, 'selectedPageId')
    assert.notProperty(parsedRawDoc, 'selectedElementId')
    assert.notProperty(parsedRawDoc, 'previewGuides')

    // Unpack & hydrate back into runtime state
    const unpacked = await unpackFanzineArchive(archiveBytes)
    assert.deepEqual(unpacked.warnings, [])
    assert.equal(unpacked.assets.size, 2)
    assert.isNotNull(unpacked.preview)
    assert.equal(unpacked.preview!.path, 'preview/cover.webp')

    const hydrated = hydrateZineDocumentToState(unpacked.document, (assetId) => ({
      src: `blob:hydrated/${assetId}`,
    }))

    assert.equal(hydrated.exportGuides, false)
    assert.equal(hydrated.exportSafeMargins, true)
    assert.deepEqual(hydrated.documentMeta, {
      title: 'Risograph Nights #1',
      createdAt: '2026-06-15T10:30:00.000Z',
    })
    assert.deepEqual(hydrated.pageElementIds, state.pageElementIds)
    assert.deepEqual(hydrated.pageStyles, state.pageStyles)

    // Verify shared PNG got deduplicated to the exact same runtime URL across ImageElement & Rect fillImage
    const coverPhoto = hydrated.elements['el-cover-photo']
    const p1Rect = hydrated.elements['el-p1-rect-fill']
    assert.equal(coverPhoto.type, 'image')
    assert.equal(p1Rect.type, 'rect')
    if (coverPhoto.type === 'image' && p1Rect.type === 'rect') {
      assert.equal(coverPhoto.src, p1Rect.fillImage?.src)
      assert.equal(coverPhoto.filter, 'risograph')
      assert.equal(coverPhoto.risographColor, '#1f57c3')
      assert.equal(p1Rect.fillImage?.filter, 'halftone')
    }

    // Verify starter asset was bundled and hydrated cleanly
    const p2Circle = hydrated.elements['el-p2-circle-starter']
    assert.equal(p2Circle.type, 'circle')
    if (p2Circle.type === 'circle') {
      const starterHash = await sha256Hex(STARTER_WEBP)
      assert.equal(p2Circle.fillImage?.src, `blob:hydrated/${starterHash}`)
      assert.equal(p2Circle.fillImage?.filter, 'bw')
    }

    // Verify text, line, and pattern fidelity
    assert.deepEqual(hydrated.elements['el-cover-title'], state.elements['el-cover-title'])
    assert.deepEqual(hydrated.elements['el-p3-line'], state.elements['el-p3-line'])
    assert.deepEqual(hydrated.elements['el-p4-pattern'], state.elements['el-p4-pattern'])
  })

  test('applies graceful fallbacks with deduplicated warnings for unknown font, texture, filter, and extra keys', async ({
    assert,
  }) => {
    const assetHash = await sha256Hex(FIXTURE_PNG)
    const manifest = {
      containerVersion: 1,
      schemaVersion: 1,
      type: FANZINE_MIME_TYPE,
      app: { name: 'fanzines.app' },
      entry: 'zine.json',
      preview: null,
      title: 'Forward compat test',
      format: 'mini-8',
      paperSize: 'a4',
      pageCount: 8,
      elementCount: 3,
      assetCount: 1,
      createdAt: '2026-06-15T00:00:00.000Z',
      updatedAt: '2026-06-15T00:00:00.000Z',
      futureField: 'ignored',
    }
    const zineDoc = {
      schemaVersion: 1,
      format: 'mini-8',
      paperSize: 'a4',
      metadata: { title: 'Forward compat test', createdAt: '2026-06-15T00:00:00.000Z' },
      print: { guides: true, safeMargins: true },
      pages: [
        {
          id: 'front-cover',
          style: { backgroundColor: '#ffffff', texture: 'linen-weave' },
          elements: [
            {
              id: 't1',
              type: 'text',
              x: 10,
              y: 10,
              width: 300,
              height: 100,
              rotation: 0,
              opacity: 1,
              text: 'Hello',
              fontFamily: 'FutureDisplay',
              fontSize: 48,
              fontStyle: 'normal',
              fill: '#0b0a09',
              align: 'left',
              lineHeight: 1.2,
              futureProp: true,
            },
            {
              id: 't2',
              type: 'text',
              x: 10,
              y: 120,
              width: 300,
              height: 100,
              rotation: 0,
              opacity: 1,
              text: 'World',
              fontFamily: 'FutureDisplay',
              fontSize: 48,
              fontStyle: 'normal',
              fill: '#0b0a09',
              align: 'left',
              lineHeight: 1.2,
            },
            {
              id: 'img1',
              type: 'image',
              x: 0,
              y: 0,
              width: 200,
              height: 100,
              rotation: 0,
              opacity: 1,
              src: `asset://${assetHash}`,
              naturalWidth: 600,
              naturalHeight: 300,
              filter: 'cyber-duotone',
            },
          ],
        },
      ],
      assets: {
        [assetHash]: {
          id: assetHash,
          path: `assets/${assetHash}.png`,
          mimeType: 'image/png',
          bytes: FIXTURE_PNG.byteLength,
        },
      },
    }

    const archive = createZipArchive([
      { name: 'manifest.json', data: textEncoder.encode(JSON.stringify(manifest)) },
      { name: 'zine.json', data: textEncoder.encode(JSON.stringify(zineDoc)) },
      { name: `assets/${assetHash}.png`, data: FIXTURE_PNG },
      // Extra forward-compatible file in archive should be safely ignored
      { name: 'extra/notes.txt', data: textEncoder.encode('future sidecar') },
      { name: 'fonts/README.txt', data: textEncoder.encode('legacy sidecar') },
    ])

    const unpacked = await unpackFanzineArchive(archive)
    assert.deepEqual(unpacked.warnings, [
      { code: 'UNKNOWN_TEXTURE', value: 'linen-weave' },
      { code: 'UNKNOWN_FONT', value: 'FutureDisplay' },
      { code: 'UNKNOWN_FILTER', value: 'cyber-duotone' },
    ])

    const cover = unpacked.document.pages[0]
    assert.equal(cover.style.texture, 'none')
    assert.equal(cover.elements[0].type, 'text')
    if (cover.elements[0].type === 'text') {
      assert.equal(cover.elements[0].fontFamily, 'Outfit')
    }
    if (cover.elements[2].type === 'image') {
      assert.equal(cover.elements[2].filter, 'none')
    }
  })

  test('rejects a bundled font with {$self}')
    .with([
      'missing bytes',
      'wrong length',
      'wrong digest',
      'wrong extension',
      'bad directory',
      'variable tables',
      'bad internal checksum',
      'wrong weight',
      'wrong family',
      'wrong style',
      'missing notices',
      'invalid notice',
      'missing reference',
      'synthetic style',
      'private path',
      'unexpected entry',
      'mismatched version',
      'over 15 MiB',
    ])
    .run(async ({ assert }, problem) => {
      const entries = await readZipArchive(
        readFileSync(new URL('../../tests/fixtures/orbit.fanzine', import.meta.url))
      )
      const json = entries.find((e) => e.name === 'zine.json')!
      const doc = JSON.parse(textDecoder.decode(json.data))
      const face = entries.find((e) => e.name.endsWith('.ttf'))!
      const id = face.name.slice(6, -4)
      const record = doc.fonts[id]
      const text = doc.pages[0].elements[0]
      let code = 'INVALID_FONT'
      switch (problem) {
        case 'missing bytes':
          entries.splice(entries.indexOf(face), 1)
          break
        case 'wrong length':
          record.bytes--
          break
        case 'wrong digest':
          face.data[400] ^= 1
          break
        case 'wrong extension':
          face.name = record.path = face.name.replace('.ttf', '.otf')
          break
        case 'bad directory':
        case 'bad internal checksum':
        case 'variable tables': {
          if (problem === 'bad directory') face.data.fill(255, 20, 24)
          else if (problem === 'variable tables') face.data.set(textEncoder.encode('fvar'), 12)
          else face.data[face.data.length - 1] ^= 1
          const changed = await sha256Hex(face.data)
          face.name = record.path = 'fonts/' + changed + '.ttf'
          delete doc.fonts[id]
          doc.fonts[changed] = record
          text.fontFamily = 'fz-' + changed
          break
        }
        case 'wrong weight':
          record.weight = 300
          break
        case 'wrong family':
          record.family = 'Impostor'
          break
        case 'wrong style':
          record.style = 'Regular'
          break
        case 'missing notices':
          delete record.notices
          break
        case 'invalid notice':
          record.notices = [{ url: 'https://private.invalid' }]
          break
        case 'missing reference':
          text.fontFamily = 'fz-' + '0'.repeat(64)
          break
        case 'synthetic style':
          text.fontStyle = 'bold'
          break
        case 'private path':
          face.name = record.path = 'fonts/private.ttf'
          code = 'UNSAFE_PATH'
          break
        case 'unexpected entry':
          entries.push({ ...face, name: 'extra/private.txt' })
          code = 'INVALID_MANIFEST'
          break
        case 'mismatched version':
          doc.schemaVersion = 1
          code = 'INVALID_MANIFEST'
          break
        case 'over 15 MiB':
          face.data = new Uint8Array(15 * 1024 * 1024 + 1)
          code = 'ARCHIVE_LIMIT_EXCEEDED'
          break
      }
      json.data = textEncoder.encode(JSON.stringify(doc))
      // flow-allow testing.md: assert.rejects cannot verify the localized error code separately from the message.
      try {
        await unpackFanzineArchive(createZipArchive(entries))
        assert.fail('Accepted ' + problem)
      } catch (error) {
        assert.instanceOf(error, FanzineFileError)
        assert.equal((error as FanzineFileError).code, code)
      }
    })

  test('rejects newer versions and unsupported formats with typed error codes')
    .with([
      {
        label: 'newer containerVersion',
        manifest: { containerVersion: 2, schemaVersion: 1, format: 'mini-8', paperSize: 'a4' },
        doc: { schemaVersion: 1, format: 'mini-8', paperSize: 'a4', pages: [] },
        expectedCode: 'UNSUPPORTED_VERSION',
      },
      {
        label: 'newer schemaVersion',
        manifest: { containerVersion: 1, schemaVersion: 3, format: 'mini-8', paperSize: 'a4' },
        doc: { schemaVersion: 3, format: 'mini-8', paperSize: 'a4', pages: [] },
        expectedCode: 'UNSUPPORTED_VERSION',
      },
      {
        label: 'unsupported paperSize',
        manifest: { containerVersion: 1, schemaVersion: 1, format: 'mini-8', paperSize: 'letter' },
        doc: { schemaVersion: 1, format: 'mini-8', paperSize: 'letter', pages: [] },
        expectedCode: 'UNSUPPORTED_FORMAT',
      },
      {
        label: 'unsupported format',
        manifest: { containerVersion: 1, schemaVersion: 1, format: 'saddle-16', paperSize: 'a4' },
        doc: { schemaVersion: 1, format: 'saddle-16', paperSize: 'a4', pages: [] },
        expectedCode: 'UNSUPPORTED_FORMAT',
      },
      {
        label: 'unsupported pageUnits',
        manifest: { containerVersion: 1, schemaVersion: 1, format: 'mini-8', paperSize: 'a4' },
        doc: {
          schemaVersion: 1,
          format: 'mini-8',
          paperSize: 'a4',
          pageUnits: { width: 500, height: 700 },
          pages: [],
        },
        expectedCode: 'UNSUPPORTED_FORMAT',
      },
    ])
    .run(async ({ assert }, { manifest, doc, expectedCode }) => {
      const archive = createZipArchive([
        { name: 'manifest.json', data: textEncoder.encode(JSON.stringify(manifest)) },
        { name: 'zine.json', data: textEncoder.encode(JSON.stringify(doc)) },
        { name: 'fonts/future.woff', data: textEncoder.encode('future font format') },
      ])

      try {
        await unpackFanzineArchive(archive)
        assert.fail(`Expected ${expectedCode} error`)
      } catch (error) {
        assert.instanceOf(error, FanzineFileError)
        assert.equal((error as FanzineFileError).code, expectedCode)
      }
    })

  test('rejects corrupt, tampered, SVG-disguised, missing-asset, and over-limit archives', async ({
    assert,
  }) => {
    const validManifest = {
      containerVersion: 1,
      schemaVersion: 1,
      format: 'mini-8',
      paperSize: 'a4',
    }

    // 1. Missing manifest.json
    const noManifest = createZipArchive([{ name: 'zine.json', data: textEncoder.encode('{}') }])
    try {
      await unpackFanzineArchive(noManifest)
      assert.fail('Expected MISSING_MANIFEST')
    } catch (error) {
      assert.equal((error as FanzineFileError).code, 'MISSING_MANIFEST')
    }

    // 2. Missing referenced asset
    const missingHash = 'a'.repeat(64)
    const missingAssetZip = createZipArchive([
      { name: 'manifest.json', data: textEncoder.encode(JSON.stringify(validManifest)) },
      {
        name: 'zine.json',
        data: textEncoder.encode(
          JSON.stringify({
            schemaVersion: 1,
            format: 'mini-8',
            paperSize: 'a4',
            pages: [
              {
                id: 'front-cover',
                elements: [
                  {
                    id: 'img-1',
                    type: 'image',
                    x: 0,
                    y: 0,
                    width: 100,
                    height: 100,
                    rotation: 0,
                    opacity: 1,
                    src: `asset://${missingHash}`,
                    naturalWidth: 100,
                    naturalHeight: 100,
                  },
                ],
              },
            ],
            assets: {
              [missingHash]: {
                id: missingHash,
                path: `assets/${missingHash}.png`,
                mimeType: 'image/png',
                bytes: 10,
              },
            },
          })
        ),
      },
    ])
    try {
      await unpackFanzineArchive(missingAssetZip)
      assert.fail('Expected MISSING_ASSET')
    } catch (error) {
      assert.equal((error as FanzineFileError).code, 'MISSING_ASSET')
    }

    // 3. SVG disguised as .png
    const svgBytes = textEncoder.encode(
      '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'
    )
    const svgHash = await sha256Hex(svgBytes)
    const svgDisguiseZip = createZipArchive([
      { name: 'manifest.json', data: textEncoder.encode(JSON.stringify(validManifest)) },
      {
        name: 'zine.json',
        data: textEncoder.encode(
          JSON.stringify({
            schemaVersion: 1,
            format: 'mini-8',
            paperSize: 'a4',
            pages: [
              {
                id: 'front-cover',
                elements: [
                  {
                    id: 'img-svg',
                    type: 'image',
                    x: 0,
                    y: 0,
                    width: 100,
                    height: 100,
                    rotation: 0,
                    opacity: 1,
                    src: `asset://${svgHash}`,
                    naturalWidth: 100,
                    naturalHeight: 100,
                  },
                ],
              },
            ],
            assets: {
              [svgHash]: {
                id: svgHash,
                path: `assets/${svgHash}.png`,
                mimeType: 'image/png',
                bytes: svgBytes.byteLength,
              },
            },
          })
        ),
      },
      { name: `assets/${svgHash}.png`, data: svgBytes },
    ])
    try {
      await unpackFanzineArchive(svgDisguiseZip)
      assert.fail('Expected INVALID_ASSET for SVG disguise')
    } catch (error) {
      assert.equal((error as FanzineFileError).code, 'INVALID_ASSET')
    }

    // 4. Tampered PNG bytes (valid PNG magic bytes, wrong SHA-256 hash)
    const wrongHash = 'b'.repeat(64)
    const tamperedZip = createZipArchive([
      { name: 'manifest.json', data: textEncoder.encode(JSON.stringify(validManifest)) },
      {
        name: 'zine.json',
        data: textEncoder.encode(
          JSON.stringify({
            schemaVersion: 1,
            format: 'mini-8',
            paperSize: 'a4',
            pages: [
              {
                id: 'front-cover',
                elements: [
                  {
                    id: 'img-tampered',
                    type: 'image',
                    x: 0,
                    y: 0,
                    width: 100,
                    height: 100,
                    rotation: 0,
                    opacity: 1,
                    src: `asset://${wrongHash}`,
                    naturalWidth: 600,
                    naturalHeight: 300,
                  },
                ],
              },
            ],
            assets: {
              [wrongHash]: {
                id: wrongHash,
                path: `assets/${wrongHash}.png`,
                mimeType: 'image/png',
                bytes: FIXTURE_PNG.byteLength,
              },
            },
          })
        ),
      },
      { name: `assets/${wrongHash}.png`, data: FIXTURE_PNG },
    ])
    try {
      await unpackFanzineArchive(tamperedZip)
      assert.fail('Expected INVALID_ASSET for SHA-256 tamper')
    } catch (error) {
      assert.equal((error as FanzineFileError).code, 'INVALID_ASSET')
    }

    // 5. Over max element limit
    const tooManyElements = Array.from({ length: MAX_FANZINE_ELEMENT_COUNT + 1 }, (_, i) => ({
      id: `el-${i}`,
      type: 'line',
      x: 0,
      y: 0,
      width: 100,
      height: 0,
      rotation: 0,
      opacity: 1,
      stroke: '#0b0a09',
      strokeWidth: 2,
    }))
    const overLimitZip = createZipArchive([
      { name: 'manifest.json', data: textEncoder.encode(JSON.stringify(validManifest)) },
      {
        name: 'zine.json',
        data: textEncoder.encode(
          JSON.stringify({
            schemaVersion: 1,
            format: 'mini-8',
            paperSize: 'a4',
            pages: [{ id: 'front-cover', elements: tooManyElements }],
            assets: {},
          })
        ),
      },
    ])
    try {
      await unpackFanzineArchive(overLimitZip)
      assert.fail('Expected INVALID_DOCUMENT for element count limit')
    } catch (error) {
      assert.equal((error as FanzineFileError).code, 'INVALID_DOCUMENT')
    }

    // 6. Oversized pattern box that would otherwise OOM dot-grid generation
    const hugePatternZip = createZipArchive([
      { name: 'manifest.json', data: textEncoder.encode(JSON.stringify(validManifest)) },
      {
        name: 'zine.json',
        data: textEncoder.encode(
          JSON.stringify({
            schemaVersion: 1,
            format: 'mini-8',
            paperSize: 'a4',
            pages: [
              {
                id: 'front-cover',
                elements: [
                  {
                    id: 'pat-bomb',
                    type: 'pattern',
                    x: 0,
                    y: 0,
                    width: 1_000_000,
                    height: 1_000_000,
                    rotation: 0,
                    opacity: 1,
                    pattern: 'dot-grid',
                    spacing: 27,
                    stroke: '#0b0a09',
                    strokeWidth: 4,
                  },
                ],
              },
            ],
            assets: {},
          })
        ),
      },
    ])
    try {
      await unpackFanzineArchive(hugePatternZip)
      assert.fail('Expected INVALID_DOCUMENT for oversized pattern')
    } catch (error) {
      assert.equal((error as FanzineFileError).code, 'INVALID_DOCUMENT')
    }
  })

  test('deduplicates colliding element IDs across pages during hydration', async ({ assert }) => {
    const validManifest = {
      containerVersion: 1,
      schemaVersion: 1,
      format: 'mini-8',
      paperSize: 'a4',
    }
    const collidingZip = createZipArchive([
      { name: 'manifest.json', data: textEncoder.encode(JSON.stringify(validManifest)) },
      {
        name: 'zine.json',
        data: textEncoder.encode(
          JSON.stringify({
            schemaVersion: 1,
            format: 'mini-8',
            paperSize: 'a4',
            pages: [
              {
                id: 'front-cover',
                elements: [
                  {
                    id: 'dup-id',
                    type: 'line',
                    x: 10,
                    y: 10,
                    width: 200,
                    height: 0,
                    rotation: 0,
                    opacity: 1,
                    stroke: '#0b0a09',
                    strokeWidth: 4,
                  },
                ],
              },
              {
                id: 'p1',
                elements: [
                  {
                    id: 'dup-id',
                    type: 'line',
                    x: 20,
                    y: 20,
                    width: 300,
                    height: 0,
                    rotation: 0,
                    opacity: 1,
                    stroke: '#d25a36',
                    strokeWidth: 6,
                  },
                ],
              },
            ],
            assets: {},
          })
        ),
      },
    ])

    const unpacked = await unpackFanzineArchive(collidingZip)
    const hydrated = hydrateZineDocumentToState(unpacked.document, () => ({ src: '' }))

    const coverIds = hydrated.pageElementIds['front-cover']
    const p1Ids = hydrated.pageElementIds.p1
    assert.lengthOf(coverIds, 1)
    assert.lengthOf(p1Ids, 1)
    assert.notEqual(coverIds[0], p1Ids[0])
    assert.equal(Object.keys(hydrated.elements).length, 2)
    assert.equal(hydrated.elements[coverIds[0]].pageId, 'front-cover')
    assert.equal(hydrated.elements[p1Ids[0]].pageId, 'p1')
  })

  test('detects non-default JPEG EXIF orientation values', ({ assert }) => {
    const buildExifJpeg = (orientation: number) => {
      const exif = new Uint8Array([
        0x45,
        0x78,
        0x69,
        0x66,
        0x00,
        0x00,
        0x4d,
        0x4d,
        0x00,
        0x2a,
        0x00,
        0x00,
        0x00,
        0x08,
        0x00,
        0x01,
        0x01,
        0x12,
        0x00,
        0x03,
        0x00,
        0x00,
        0x00,
        0x01,
        0x00,
        orientation,
        0x00,
        0x00,
        0x00,
        0x00,
        0x00,
        0x00,
      ])
      const len = exif.byteLength + 2
      const out = new Uint8Array(6 + exif.byteLength + 2)
      out.set([0xff, 0xd8, 0xff, 0xe1, (len >> 8) & 0xff, len & 0xff], 0)
      out.set(exif, 6)
      out.set([0xff, 0xd9], 6 + exif.byteLength)
      return out
    }

    assert.isTrue(hasNonDefaultJpegOrientation(buildExifJpeg(6)))
    assert.isFalse(hasNonDefaultJpegOrientation(buildExifJpeg(1)))
  })

  test('drops metadata.locale longer than 10 characters and trims valid locales', ({ assert }) => {
    const base = {
      schemaVersion: 1,
      format: 'mini-8',
      paperSize: 'a4',
      pages: [],
      assets: {},
    }

    const kept = migrateZineDocument({ ...base, metadata: { title: 'Test', locale: '  pt-BR  ' } })
    assert.equal(kept.document.metadata.locale, 'pt-BR')

    const dropped = migrateZineDocument({
      ...base,
      metadata: { title: 'Test', locale: 'en-US-x-long' },
    })
    assert.isUndefined(dropped.document.metadata.locale)

    const blank = migrateZineDocument({ ...base, metadata: { title: 'Test', locale: '   ' } })
    assert.isUndefined(blank.document.metadata.locale)
  })

  test('rejects text elements whose fontFamily exceeds 120 characters', ({ assert }) => {
    const doc = {
      schemaVersion: 1,
      format: 'mini-8',
      paperSize: 'a4',
      pages: [
        {
          id: 'front-cover',
          elements: [
            {
              id: 't-long-font',
              type: 'text',
              x: 0,
              y: 0,
              width: 200,
              height: 80,
              rotation: 0,
              opacity: 1,
              text: 'Hello',
              fontFamily: 'F'.repeat(121),
              fontSize: 32,
              fontStyle: 'normal',
              fill: '#0b0a09',
              align: 'left',
              lineHeight: 1.2,
            },
          ],
        },
      ],
      assets: {},
    }

    try {
      migrateZineDocument(doc)
      assert.fail('Expected INVALID_DOCUMENT for oversized fontFamily')
    } catch (error) {
      assert.instanceOf(error, FanzineFileError)
      assert.equal((error as FanzineFileError).code, 'INVALID_DOCUMENT')
    }
  })

  test('serializes state with a custom asset resolver for cloud saves', async ({ assert }) => {
    const state = createRichZineState()
    const uploadedShaA = '1'.repeat(64)
    const uploadedShaB = '2'.repeat(64)
    const resolvedSrcs: string[] = []

    const { document, elementCount } = await buildZineDocumentFromState(
      state,
      async (src, meta) => {
        resolvedSrcs.push(src)
        const id = src.includes('user-photo') ? uploadedShaA : uploadedShaB
        const mimeType = id === uploadedShaA ? 'image/png' : 'image/webp'
        const ext = id === uploadedShaA ? 'png' : 'webp'
        return {
          id,
          path: `assets/${id}.${ext}`,
          mimeType,
          bytes: 1234,
          ...(meta.naturalWidth ? { naturalWidth: meta.naturalWidth } : {}),
          ...(meta.naturalHeight ? { naturalHeight: meta.naturalHeight } : {}),
          ...(meta.fileName ? { fileName: meta.fileName } : {}),
        }
      },
      { locale: 'es', updatedAt: '2026-06-16T12:00:00.000Z' }
    )

    assert.equal(elementCount, 6)
    assert.deepEqual(resolvedSrcs, [
      'blob:https://fanzines.app/user-photo-1',
      'blob:https://fanzines.app/user-photo-duplicate',
      '/images/templates/photo-sunlit.webp',
    ])
    assert.equal(document.metadata.locale, 'es')
    assert.deepEqual(Object.keys(document.assets).sort(), [uploadedShaA, uploadedShaB])

    const coverImage = document.pages[0].elements[0]
    assert.equal(coverImage.type, 'image')
    assert.notProperty(coverImage, 'pageId')
    if (coverImage.type === 'image') {
      assert.equal(coverImage.src, `asset://${uploadedShaA}`)
    }

    const p1Rect = document.pages[1].elements[0]
    assert.equal(p1Rect.type, 'rect')
    if (p1Rect.type === 'rect') {
      assert.equal(p1Rect.fillImage?.src, `asset://${uploadedShaA}`)
    }
  })

  test('detects AVIF from compatible brands even on non-zero byteOffset views', ({ assert }) => {
    const padded = new Uint8Array(28)
    // 4-byte prefix + 24-byte ftyp box with majorBrand "mif1" and compatible brand "avif"
    padded.set(
      [
        0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x69, 0x66, 0x31, 0, 0, 0, 0, 0x6d, 0x69, 0x61,
        0x66, 0x61, 0x76, 0x69, 0x66,
      ],
      4
    )
    const slice = padded.subarray(4)

    assert.equal(detectImageMime(slice), 'image/avif')
  })

  test('omits rejected image filenames during editable export', async ({ assert }) => {
    const state = createRichZineState()
    const coverPhoto = state.elements['el-cover-photo']
    if (coverPhoto.type === 'image') {
      coverPhoto.fileName = 'private\\ '
    }
    const p1Rect = state.elements['el-p1-rect-fill']
    if (p1Rect.type === 'rect' && p1Rect.fillImage) {
      p1Rect.fillImage.fileName = 'folder/'
    }

    const pkg = await serializeZineStateToDocument(state, async (src) =>
      src.includes('user-photo') ? FIXTURE_PNG : STARTER_WEBP
    )

    const serializedImage = pkg.document.pages[0].elements.find((el) => el.id === 'el-cover-photo')
    assert.equal(serializedImage?.type, 'image')
    if (serializedImage?.type === 'image') {
      assert.notProperty(serializedImage, 'fileName')
    }

    const serializedRect = pkg.document.pages[1].elements.find((el) => el.id === 'el-p1-rect-fill')
    assert.equal(serializedRect?.type, 'rect')
    if (serializedRect?.type === 'rect') {
      assert.notProperty(serializedRect.fillImage, 'fileName')
    }

    const coverAsset = Object.values(pkg.document.assets).find(
      (asset) => asset.mimeType === 'image/png'
    )
    assert.isDefined(coverAsset)
    assert.notProperty(coverAsset, 'fileName')
  })
})

import { test } from '@japa/runner'
import FanzineDocument from '#fanzine/fanzine_document'
import ImagePayload from '#fanzine/image_payload'
import {
  TINY_PNG_BYTES,
  createAvifBytes,
  createJpegWithExifBytes,
  createSampleZineDocument,
} from '#tests/helpers/zine_fixtures'

test.group('FanzineDocument', () => {
  test('parses a valid document and extracts asset references and counts', ({ assert }) => {
    const sha = 'a'.repeat(64)
    const raw = createSampleZineDocument({ title: '  My Issue #1  ', assetSha256: sha })

    const doc = FanzineDocument.parse(raw)

    assert.equal(doc.title(), 'My Issue #1')
    assert.equal(doc.elementCount(), 2)
    assert.equal(doc.filledPageCount(), 1)
    assert.deepEqual(doc.referencedAssetIds(), [sha])
  })

  test('rejects external http image URLs in document elements', ({ assert }) => {
    const raw = createSampleZineDocument()
    raw.pages[0].elements.push({
      id: 'bad-img',
      type: 'image',
      src: 'https://evil.example/tracker.png',
      naturalWidth: 100,
      naturalHeight: 100,
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      rotation: 0,
      opacity: 1,
    })

    assert.throws(() => FanzineDocument.parse(raw), /asset:\/\/<sha256>/)
  })

  test('rejects documents with unsupported schema versions', ({ assert }) => {
    const raw = { ...createSampleZineDocument(), schemaVersion: 3 }

    assert.throws(() => FanzineDocument.parse(raw), /Unsupported zine schemaVersion/)
  })

  test('normalizes metadata.locale when value is {label}')
    .with([
      { label: 'padded valid locale', input: '  es-ES  ', expected: 'es-ES' },
      { label: 'longer than 10 characters', input: 'en-US-x-long', expected: null },
      { label: 'blank whitespace', input: '   ', expected: null },
    ])
    .run(({ assert }, { input, expected }) => {
      const raw = createSampleZineDocument()
      raw.metadata.locale = input

      assert.equal(FanzineDocument.parse(raw).locale(), expected)
    })

  test('rejects text elements with fontFamily longer than 120 characters', ({ assert }) => {
    const raw = createSampleZineDocument()
    raw.pages[0].elements.push({
      id: 'bad-font',
      type: 'text',
      text: 'Hi',
      fontFamily: 'F'.repeat(121),
      fontSize: 36,
      fontStyle: 'normal',
      fill: '#0b0a09',
      align: 'left',
      lineHeight: 1.2,
      x: 0,
      y: 0,
      width: 200,
      height: 80,
      rotation: 0,
      opacity: 1,
    })

    assert.throws(() => FanzineDocument.parse(raw), /Invalid fontFamily/)
  })
})

test.group('ImagePayload', () => {
  test('sniffs PNG magic bytes, reads dimensions, and computes SHA-256', ({ assert }) => {
    const payload = ImagePayload.fromBytes(new Uint8Array(TINY_PNG_BYTES))

    assert.equal(payload.mimeType(), 'image/png')
    assert.equal(payload.extension(), 'png')
    assert.deepEqual(payload.dimensions(), { width: 1, height: 1 })
    assert.match(payload.sha256(), /^[0-9a-f]{64}$/)
  })

  test('rejects SVG markup disguised as an image', ({ assert }) => {
    const svg = new TextEncoder().encode(
      '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'
    )

    assert.throws(() => ImagePayload.fromBytes(svg), /Unsupported or invalid raster image/)
  })

  test('rejects PNG decompression bombs exceeding safe dimensions', ({ assert }) => {
    const bomb = new Uint8Array(TINY_PNG_BYTES)
    const view = new DataView(bomb.buffer, bomb.byteOffset, bomb.byteLength)
    view.setUint32(16, 12000, false) // width = 12000px > 8192px

    assert.throws(() => ImagePayload.fromBytes(bomb), /Image dimensions exceed safe limits/)
  })

  test('losslessly strips EXIF GPS metadata from JPEG uploads', ({ assert }) => {
    const rawJpeg = createJpegWithExifBytes()
    assert.include(Buffer.from(rawJpeg).toString('ascii'), 'FAKE_GPS_COORDINATES_42')

    const stripped = ImagePayload.fromBytes(rawJpeg).stripMetadata()

    assert.equal(stripped.mimeType(), 'image/jpeg')
    assert.deepEqual(stripped.dimensions(), { width: 1, height: 1 })
    assert.notInclude(Buffer.from(stripped.bytes()).toString('ascii'), 'FAKE_GPS_COORDINATES_42')
  })

  test('reads dimensions from a valid AVIF ispe box', ({ assert }) => {
    const valid = ImagePayload.fromBytes(new Uint8Array(createAvifBytes({ width: 64, height: 32 })))

    assert.equal(valid.mimeType(), 'image/avif')
    assert.deepEqual(valid.dimensions(), { width: 64, height: 32 })
  })

  test('rejects an AVIF whose dimensions cannot be verified', ({ assert }) => {
    assert.throws(
      () => ImagePayload.fromBytes(new Uint8Array(createAvifBytes())),
      /Could not verify image dimensions/
    )
  })

  test('rejects a deeply nested AVIF without overflowing the call stack', ({ assert }) => {
    const ftyp = createAvifBytes()
    const nestingDepth = 20_000
    const ispeSize = 20
    const bytes = new Uint8Array(ftyp.byteLength + nestingDepth * 8 + ispeSize)
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    bytes.set(ftyp, 0)

    for (let i = 0; i < nestingDepth; i++) {
      const boxOffset = ftyp.byteLength + i * 8
      view.setUint32(boxOffset, (nestingDepth - i) * 8 + ispeSize, false)
      bytes.set([0x69, 0x70, 0x72, 0x70], boxOffset + 4) // 'iprp'
    }

    const ispeOffset = ftyp.byteLength + nestingDepth * 8
    view.setUint32(ispeOffset, ispeSize, false)
    bytes.set([0x69, 0x73, 0x70, 0x65], ispeOffset + 4) // 'ispe'
    view.setUint32(ispeOffset + 12, 64, false)
    view.setUint32(ispeOffset + 16, 32, false)

    assert.throws(() => ImagePayload.fromBytes(bytes), /Could not verify image dimensions/)
  })

  test('rejects a truncated JPEG whose dimensions cannot be verified', ({ assert }) => {
    const truncatedJpeg = new Uint8Array([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0xff, 0xd9,
    ])

    assert.throws(() => ImagePayload.fromBytes(truncatedJpeg), /Could not verify image dimensions/)
  })
})

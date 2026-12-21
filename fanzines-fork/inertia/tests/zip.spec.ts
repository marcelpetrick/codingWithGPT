import { deflateRawSync } from 'node:zlib'
import { test } from '@japa/runner'
import {
  ZipArchiveError,
  assertSafeZipEntryPath,
  crc32,
  createCompressedZipArchive,
  createZipArchive,
  readZipArchive,
} from '../utils/zip.js'
import { parseZipArchive } from './zip_parser.js'

const textEncoder = new TextEncoder()

function buildRawZipWithCustomHeaders(options: {
  name: string
  data: Uint8Array
  compressedData?: Uint8Array
  compressionMethod?: number
  flags?: number
  overrideCrc?: number
  overrideUncompressedSize?: number
  useDataDescriptor?: boolean
}): Uint8Array {
  const nameBytes = textEncoder.encode(options.name)
  const compressed = options.compressedData ?? options.data
  const method = options.compressionMethod ?? 0
  const flags = (options.flags ?? 0x0800) | (options.useDataDescriptor ? 0x0008 : 0)
  const entryCrc = options.overrideCrc ?? crc32(options.data)
  const uncompressedSize = options.overrideUncompressedSize ?? options.data.byteLength

  const localSize = 30 + nameBytes.byteLength + compressed.byteLength
  const cdSize = 46 + nameBytes.byteLength
  const totalSize = localSize + cdSize + 22

  const buffer = new ArrayBuffer(totalSize)
  const bytes = new Uint8Array(buffer)
  const view = new DataView(buffer)

  // Local file header
  view.setUint32(0, 0x04034b50, true)
  view.setUint16(4, 20, true)
  view.setUint16(6, flags, true)
  view.setUint16(8, method, true)
  view.setUint32(14, options.useDataDescriptor ? 0 : entryCrc, true)
  view.setUint32(18, options.useDataDescriptor ? 0 : compressed.byteLength, true)
  view.setUint32(22, options.useDataDescriptor ? 0 : uncompressedSize, true)
  view.setUint16(26, nameBytes.byteLength, true)
  view.setUint16(28, 0, true)
  bytes.set(nameBytes, 30)
  bytes.set(compressed, 30 + nameBytes.byteLength)

  // Central directory header
  const cdOffset = localSize
  view.setUint32(cdOffset, 0x02014b50, true)
  view.setUint16(cdOffset + 4, 20, true)
  view.setUint16(cdOffset + 6, 20, true)
  view.setUint16(cdOffset + 8, flags, true)
  view.setUint16(cdOffset + 10, method, true)
  view.setUint32(cdOffset + 16, entryCrc, true)
  view.setUint32(cdOffset + 20, compressed.byteLength, true)
  view.setUint32(cdOffset + 24, uncompressedSize, true)
  view.setUint16(cdOffset + 28, nameBytes.byteLength, true)
  view.setUint32(cdOffset + 42, 0, true)
  bytes.set(nameBytes, cdOffset + 46)

  // EOCD
  const eocdOffset = cdOffset + cdSize
  view.setUint32(eocdOffset, 0x06054b50, true)
  view.setUint16(eocdOffset + 8, 1, true)
  view.setUint16(eocdOffset + 10, 1, true)
  view.setUint32(eocdOffset + 12, cdSize, true)
  view.setUint32(eocdOffset + 16, cdOffset, true)

  return bytes
}

test.group('zip', () => {
  test('computes IEEE 802.3 CRC32 for standard test vectors', ({ assert }) => {
    assert.equal(crc32(new Uint8Array(0)), 0x00000000)
    assert.equal(crc32(textEncoder.encode('123456789')), 0xcbf43926)
  })

  test('creates a valid empty Store-mode ZIP archive', ({ assert }) => {
    const archive = createZipArchive([])
    const entries = parseZipArchive(archive)

    assert.equal(archive.byteLength, 22)
    assert.deepEqual(entries, [])
  })

  test('packs multiple binary entries with exact bytes, CRC32, UTF-8 names, and DOS timestamps', ({
    assert,
  }) => {
    const firstPayload = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0xff,
    ])
    const secondPayload = textEncoder.encode('Fanzine carousel slide — edición ñ')
    const thirdPayload = new Uint8Array(0)
    const modifiedAt = new Date(2026, 11, 8, 14, 30, 12)

    const archive = createZipArchive(
      [
        { name: '01-cover.png', data: firstPayload },
        { name: '02-doble-páginas.txt', data: secondPayload },
        { name: 'empty.bin', data: thirdPayload },
      ],
      modifiedAt
    )
    const entries = parseZipArchive(archive)

    assert.lengthOf(entries, 3)

    assert.equal(entries[0].name, '01-cover.png')
    assert.equal(entries[0].compressionMethod, 0)
    assert.equal(entries[0].flags, 0x0800)
    assert.equal(entries[0].crc32, crc32(firstPayload))
    assert.equal(entries[0].compressedSize, firstPayload.byteLength)
    assert.equal(entries[0].uncompressedSize, firstPayload.byteLength)
    assert.deepEqual(Array.from(entries[0].data), Array.from(firstPayload))

    assert.equal(entries[1].name, '02-doble-páginas.txt')
    assert.equal(entries[1].flags, 0x0800)
    assert.equal(entries[1].crc32, crc32(secondPayload))
    assert.deepEqual(Array.from(entries[1].data), Array.from(secondPayload))

    assert.equal(entries[2].name, 'empty.bin')
    assert.equal(entries[2].crc32, 0)
    assert.equal(entries[2].compressedSize, 0)
    assert.equal(entries[2].data.byteLength, 0)

    const expectedDosTime = (14 << 11) | (30 << 5) | 6
    const expectedDosDate = ((2026 - 1980) << 9) | (12 << 5) | 8
    assert.equal(entries[0].dosTime, expectedDosTime)
    assert.equal(entries[0].dosDate, expectedDosDate)
  })

  test('writes and reads mixed Deflate and Store ZIP archives with exact bytes', async ({
    assert,
  }) => {
    const repetitiveJson = textEncoder.encode(
      JSON.stringify({
        pages: Array.from({ length: 40 }, (_, i) => ({ id: `p${i}`, text: 'fanzines.app' })),
      })
    )
    const binaryAsset = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4])

    const archive = await createCompressedZipArchive([
      { name: 'zine.json', data: repetitiveJson, compress: true },
      { name: 'assets/sample.png', data: binaryAsset, compress: false },
    ])

    const entries = await readZipArchive(archive)
    assert.lengthOf(entries, 2)

    assert.equal(entries[0].name, 'zine.json')
    assert.equal(entries[0].compressionMethod, 8)
    assert.isBelow(entries[0].compressedSize, repetitiveJson.byteLength)
    assert.deepEqual(Array.from(entries[0].data), Array.from(repetitiveJson))

    assert.equal(entries[1].name, 'assets/sample.png')
    assert.equal(entries[1].compressionMethod, 0)
    assert.deepEqual(Array.from(entries[1].data), Array.from(binaryAsset))
  })

  test('reads Deflate entries with bit-3 data descriptors and skips empty directory entries', async ({
    assert,
  }) => {
    const payload = textEncoder.encode('{"schemaVersion":1,"title":"Rezipped externally"}')
    const compressed = new Uint8Array(deflateRawSync(payload))
    const descriptorZip = buildRawZipWithCustomHeaders({
      name: 'zine.json',
      data: payload,
      compressedData: compressed,
      compressionMethod: 8,
      useDataDescriptor: true,
    })

    const entries = await readZipArchive(descriptorZip)
    assert.lengthOf(entries, 1)
    assert.equal(entries[0].name, 'zine.json')
    assert.deepEqual(Array.from(entries[0].data), Array.from(payload))

    const dirArchive = createZipArchive([
      { name: 'assets/', data: new Uint8Array(0) },
      { name: 'manifest.json', data: textEncoder.encode('{}') },
    ])
    const parsedDir = await readZipArchive(dirArchive)
    assert.deepEqual(
      parsedDir.map((entry) => entry.name),
      ['manifest.json']
    )
  })

  test('rejects unsafe ZIP path "{unsafePath}"')
    .with([
      { unsafePath: '../secret.txt' },
      { unsafePath: 'assets/../../etc/passwd' },
      { unsafePath: '/absolute/path.json' },
      { unsafePath: 'assets\\windows.png' },
      { unsafePath: 'C:drive.json' },
      { unsafePath: 'assets/./file.png' },
      { unsafePath: 'assets//double.png' },
      { unsafePath: 'bad\0name.json' },
    ])
    .run(({ assert }, { unsafePath }) => {
      assert.throws(() => assertSafeZipEntryPath(unsafePath), ZipArchiveError)
    })

  test('rejects corrupted CRC32, encrypted entries, duplicate names, and unsupported methods', async ({
    assert,
  }) => {
    const payload = textEncoder.encode('hello world')

    const badCrcZip = buildRawZipWithCustomHeaders({
      name: 'manifest.json',
      data: payload,
      overrideCrc: crc32(payload) ^ 0xffffffff,
    })
    await assert.rejects(() => readZipArchive(badCrcZip), /CRC32 mismatch/)

    const encryptedZip = buildRawZipWithCustomHeaders({
      name: 'manifest.json',
      data: payload,
      flags: 0x0801,
    })
    await assert.rejects(
      () => readZipArchive(encryptedZip),
      /Encrypted ZIP entries are not supported/
    )

    const unsupportedMethodZip = buildRawZipWithCustomHeaders({
      name: 'manifest.json',
      data: payload,
      compressionMethod: 99,
    })
    await assert.rejects(
      () => readZipArchive(unsupportedMethodZip),
      /Unsupported ZIP compression method/
    )

    const duplicateZip = createZipArchive([
      { name: 'manifest.json', data: payload },
      { name: 'manifest.json', data: payload },
    ])
    await assert.rejects(() => readZipArchive(duplicateZip), /Duplicate ZIP entry/)
  })

  test('enforces archive size, entry count, uncompressed cap, and zip-bomb compression ratio limits', async ({
    assert,
  }) => {
    const smallArchive = createZipArchive([
      { name: 'a.txt', data: textEncoder.encode('12345') },
      { name: 'b.txt', data: textEncoder.encode('67890') },
    ])

    await assert.rejects(
      () => readZipArchive(smallArchive, { maxArchiveBytes: 10 }),
      /exceeds maximum allowed size/
    )

    await assert.rejects(
      () => readZipArchive(smallArchive, { maxEntryCount: 1 }),
      /too many entries/
    )

    await assert.rejects(
      () => readZipArchive(smallArchive, { maxTotalUncompressedBytes: 6 }),
      /maximum total uncompressed size/
    )

    // Construct a 2 MB all-zero deflated payload (~2 KB compressed, ~1000:1 ratio) to test streaming zip-bomb guard.
    const zeroPayload = new Uint8Array(2 * 1024 * 1024)
    const bombCompressed = new Uint8Array(deflateRawSync(zeroPayload))
    const bombZip = buildRawZipWithCustomHeaders({
      name: 'zine.json',
      data: zeroPayload,
      compressedData: bombCompressed,
      compressionMethod: 8,
    })

    await assert.rejects(
      () =>
        readZipArchive(bombZip, {
          maxEntryUncompressedBytes: 5 * 1024 * 1024,
          maxTotalUncompressedBytes: 5 * 1024 * 1024,
          maxCompressionRatio: 100,
        }),
      /maximum allowed compression ratio/
    )
  })
})

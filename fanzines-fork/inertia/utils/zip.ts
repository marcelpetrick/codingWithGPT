export type ZipEntry = { name: string; data: Uint8Array }
export type ZipWriteEntry = ZipEntry & { compress?: boolean }

export type ZipArchiveErrorCode =
  | 'ARCHIVE_TOO_LARGE'
  | 'INVALID_ARCHIVE'
  | 'UNSUPPORTED_COMPRESSION'
  | 'ENCRYPTED_ENTRY'
  | 'UNSAFE_PATH'
  | 'DUPLICATE_ENTRY'
  | 'ENTRY_LIMIT_EXCEEDED'
  | 'UNCOMPRESSED_LIMIT_EXCEEDED'
  | 'COMPRESSION_RATIO_EXCEEDED'
  | 'CRC_MISMATCH'

export class ZipArchiveError extends Error {
  readonly code: ZipArchiveErrorCode

  constructor(code: ZipArchiveErrorCode, message: string) {
    super(message)
    this.name = 'ZipArchiveError'
    this.code = code
  }
}

export type ReadZipOptions = {
  maxArchiveBytes?: number
  maxTotalUncompressedBytes?: number
  maxEntryCount?: number
  maxEntryUncompressedBytes?: number
  maxEntryUncompressedBytesForPath?: (path: string) => number
  shouldReadEntry?: (path: string) => boolean
  maxCompressionRatio?: number
}

export type ReadZipEntry = {
  name: string
  compressionMethod: number
  crc32: number
  compressedSize: number
  uncompressedSize: number
  data: Uint8Array<ArrayBuffer>
}

const LOCAL_FILE_HEADER_SIGNATURE = 0x04034b50
const CENTRAL_DIRECTORY_HEADER_SIGNATURE = 0x02014b50
const END_OF_CENTRAL_DIRECTORY_SIGNATURE = 0x06054b50

const ZIP_VERSION = 20
const ENCRYPTED_FLAG = 0x0001
const DATA_DESCRIPTOR_FLAG = 0x0008
const UTF8_FILENAME_FLAG = 0x0800
const STORE_COMPRESSION_METHOD = 0
const DEFLATE_COMPRESSION_METHOD = 8

const LOCAL_HEADER_FIXED_SIZE = 30
const CENTRAL_HEADER_FIXED_SIZE = 46
const EOCD_SIZE = 22
const MAX_ZIP_COMMENT_LENGTH = 65535
const ZIP64_SENTINEL_16 = 0xffff
const ZIP64_SENTINEL_32 = 0xffffffff

const DEFAULT_MAX_ARCHIVE_BYTES = 100 * 1024 * 1024
const DEFAULT_MAX_TOTAL_UNCOMPRESSED_BYTES = 150 * 1024 * 1024
const DEFAULT_MAX_ENTRY_COUNT = 256
const DEFAULT_MAX_ENTRY_UNCOMPRESSED_BYTES = 30 * 1024 * 1024
const DEFAULT_MAX_COMPRESSION_RATIO = 100
const RATIO_CHECK_MIN_UNCOMPRESSED_BYTES = 1024 * 1024

const textEncoder = new TextEncoder()
const textDecoder = new TextDecoder('utf-8', { fatal: true })

function failZip(code: ZipArchiveErrorCode, message: string): never {
  throw new ZipArchiveError(code, message)
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let i = 0; i < 256; i++) {
    let value = i
    for (let bit = 0; bit < 8; bit++) {
      value = (value & 1) !== 0 ? 0xedb88320 ^ (value >>> 1) : value >>> 1
    }
    table[i] = value >>> 0
  }
  return table
})()

export function crc32(data: Uint8Array): number {
  let crc = 0xffffffff
  for (const byte of data) crc = CRC32_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

function concatChunks(chunks: Uint8Array[], totalBytes: number): Uint8Array<ArrayBuffer> {
  const output = new Uint8Array(totalBytes)
  let offset = 0
  for (const chunk of chunks) {
    output.set(chunk, offset)
    offset += chunk.byteLength
  }
  return output
}

function encodeDosDateTime(date: Date) {
  const year = Math.min(Math.max(date.getFullYear(), 1980), 2107)
  return {
    dosTime:
      ((date.getHours() & 0x1f) << 11) |
      ((date.getMinutes() & 0x3f) << 5) |
      (Math.floor(date.getSeconds() / 2) & 0x1f),
    dosDate:
      (((year - 1980) & 0x7f) << 9) |
      (((date.getMonth() + 1) & 0x0f) << 5) |
      (date.getDate() & 0x1f),
  }
}

type PreparedZipEntry = {
  nameBytes: Uint8Array
  compressedData: Uint8Array
  uncompressedSize: number
  compressionMethod: number
  crc: number
  localOffset: number
}

function buildZipBytes(
  prepared: readonly PreparedZipEntry[],
  localSectionSize: number,
  centralDirectorySize: number,
  modifiedAt: Date
): Uint8Array<ArrayBuffer> {
  const { dosTime, dosDate } = encodeDosDateTime(modifiedAt)
  const buffer = new ArrayBuffer(localSectionSize + centralDirectorySize + EOCD_SIZE)
  const bytes = new Uint8Array(buffer)
  const view = new DataView(buffer)
  let offset = 0

  for (const entry of prepared) {
    view.setUint32(offset, LOCAL_FILE_HEADER_SIGNATURE, true)
    view.setUint16(offset + 4, ZIP_VERSION, true)
    view.setUint16(offset + 6, UTF8_FILENAME_FLAG, true)
    view.setUint16(offset + 8, entry.compressionMethod, true)
    view.setUint16(offset + 10, dosTime, true)
    view.setUint16(offset + 12, dosDate, true)
    view.setUint32(offset + 14, entry.crc, true)
    view.setUint32(offset + 18, entry.compressedData.byteLength, true)
    view.setUint32(offset + 22, entry.uncompressedSize, true)
    view.setUint16(offset + 26, entry.nameBytes.byteLength, true)
    offset += LOCAL_HEADER_FIXED_SIZE
    bytes.set(entry.nameBytes, offset)
    offset += entry.nameBytes.byteLength
    bytes.set(entry.compressedData, offset)
    offset += entry.compressedData.byteLength
  }

  const centralDirectoryOffset = offset
  for (const entry of prepared) {
    view.setUint32(offset, CENTRAL_DIRECTORY_HEADER_SIGNATURE, true)
    view.setUint16(offset + 4, ZIP_VERSION, true)
    view.setUint16(offset + 6, ZIP_VERSION, true)
    view.setUint16(offset + 8, UTF8_FILENAME_FLAG, true)
    view.setUint16(offset + 10, entry.compressionMethod, true)
    view.setUint16(offset + 12, dosTime, true)
    view.setUint16(offset + 14, dosDate, true)
    view.setUint32(offset + 16, entry.crc, true)
    view.setUint32(offset + 20, entry.compressedData.byteLength, true)
    view.setUint32(offset + 24, entry.uncompressedSize, true)
    view.setUint16(offset + 28, entry.nameBytes.byteLength, true)
    view.setUint32(offset + 42, entry.localOffset, true)
    offset += CENTRAL_HEADER_FIXED_SIZE
    bytes.set(entry.nameBytes, offset)
    offset += entry.nameBytes.byteLength
  }

  view.setUint32(offset, END_OF_CENTRAL_DIRECTORY_SIGNATURE, true)
  view.setUint16(offset + 8, prepared.length, true)
  view.setUint16(offset + 10, prepared.length, true)
  view.setUint32(offset + 12, centralDirectorySize, true)
  view.setUint32(offset + 16, centralDirectoryOffset, true)
  return bytes
}

export function createZipArchive(
  entries: readonly ZipEntry[],
  modifiedAt: Date = new Date()
): Uint8Array<ArrayBuffer> {
  const prepared: PreparedZipEntry[] = []
  let localSectionSize = 0
  let centralDirectorySize = 0
  for (const entry of entries) {
    const nameBytes = textEncoder.encode(entry.name)
    prepared.push({
      nameBytes,
      compressedData: entry.data,
      uncompressedSize: entry.data.byteLength,
      compressionMethod: STORE_COMPRESSION_METHOD,
      crc: crc32(entry.data),
      localOffset: localSectionSize,
    })
    localSectionSize += LOCAL_HEADER_FIXED_SIZE + nameBytes.byteLength + entry.data.byteLength
    centralDirectorySize += CENTRAL_HEADER_FIXED_SIZE + nameBytes.byteLength
  }
  return buildZipBytes(prepared, localSectionSize, centralDirectorySize, modifiedAt)
}

async function deflateRaw(data: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream !== 'function' || data.byteLength === 0) return null
  try {
    const stream = new CompressionStream('deflate-raw')
    const writer = stream.writable.getWriter()
    const chunks: Uint8Array[] = []
    let totalLength = 0

    const readPromise = (async () => {
      const reader = stream.readable.getReader()
      try {
        for (;;) {
          const { done, value } = await reader.read()
          if (done) break
          chunks.push(value)
          totalLength += value.byteLength
        }
      } finally {
        reader.releaseLock()
      }
    })()

    const copy = new Uint8Array(data.byteLength)
    copy.set(data)
    await writer.write(copy)
    await writer.close()
    await readPromise
    return concatChunks(chunks, totalLength)
  } catch {
    return null
  }
}

export async function createCompressedZipArchive(
  entries: readonly ZipWriteEntry[],
  modifiedAt: Date = new Date()
): Promise<Uint8Array<ArrayBuffer>> {
  const prepared: PreparedZipEntry[] = []
  let localSectionSize = 0
  let centralDirectorySize = 0

  for (const entry of entries) {
    const nameBytes = textEncoder.encode(entry.name)
    const deflated = entry.compress ? await deflateRaw(entry.data) : null
    const useDeflate = Boolean(deflated && deflated.byteLength < entry.data.byteLength)
    const compressedData = useDeflate ? deflated! : entry.data

    prepared.push({
      nameBytes,
      compressedData,
      uncompressedSize: entry.data.byteLength,
      compressionMethod: useDeflate ? DEFLATE_COMPRESSION_METHOD : STORE_COMPRESSION_METHOD,
      crc: crc32(entry.data),
      localOffset: localSectionSize,
    })
    localSectionSize += LOCAL_HEADER_FIXED_SIZE + nameBytes.byteLength + compressedData.byteLength
    centralDirectorySize += CENTRAL_HEADER_FIXED_SIZE + nameBytes.byteLength
  }
  return buildZipBytes(prepared, localSectionSize, centralDirectorySize, modifiedAt)
}

export function assertSafeZipEntryPath(rawPath: string): { path: string; isDirectory: boolean } {
  const hasControl = [...rawPath].some((ch) => {
    const code = ch.charCodeAt(0)
    return code < 0x20 || code === 0x7f
  })
  if (!rawPath || rawPath.includes('\\') || hasControl) {
    failZip('UNSAFE_PATH', `Unsafe ZIP entry path: ${rawPath}`)
  }
  if (rawPath.startsWith('/') || /^[A-Za-z]:/.test(rawPath)) {
    failZip('UNSAFE_PATH', `Absolute ZIP entry path is not allowed: ${rawPath}`)
  }

  const isDirectory = rawPath.endsWith('/')
  const trimmed = isDirectory ? rawPath.slice(0, -1) : rawPath
  if (!trimmed) failZip('UNSAFE_PATH', 'Empty ZIP entry path')
  if (trimmed.split('/').some((seg) => !seg || seg === '.' || seg === '..')) {
    failZip('UNSAFE_PATH', `Path traversal in ZIP entry: ${rawPath}`)
  }
  return { path: rawPath, isDirectory }
}

function findEocdOffset(bytes: Uint8Array, view: DataView): number {
  if (bytes.byteLength < EOCD_SIZE) failZip('INVALID_ARCHIVE', 'ZIP archive is truncated')
  const minOffset = Math.max(0, bytes.byteLength - EOCD_SIZE - MAX_ZIP_COMMENT_LENGTH)
  for (let offset = bytes.byteLength - EOCD_SIZE; offset >= minOffset; offset--) {
    if (
      view.getUint32(offset, true) === END_OF_CENTRAL_DIRECTORY_SIGNATURE &&
      offset + EOCD_SIZE + view.getUint16(offset + 20, true) === bytes.byteLength
    ) {
      return offset
    }
  }
  failZip('INVALID_ARCHIVE', 'Missing ZIP End of Central Directory record')
}

async function inflateRawBounded(
  compressed: Uint8Array,
  maxEntryBytes: number,
  remainingTotalBytes: number,
  maxCompressionRatio: number
): Promise<Uint8Array<ArrayBuffer>> {
  if (typeof DecompressionStream !== 'function') {
    failZip('UNSUPPORTED_COMPRESSION', 'Deflate decompression is not supported in this runtime')
  }

  const hardLimit = Math.min(maxEntryBytes, remainingTotalBytes)
  const stream = new DecompressionStream('deflate-raw')
  const writer = stream.writable.getWriter()
  const reader = stream.readable.getReader()
  const chunks: Uint8Array[] = []
  let totalBytes = 0

  const copy = new Uint8Array(compressed.byteLength)
  copy.set(compressed)
  const writePromise = writer
    .write(copy)
    .then(() => writer.close())
    .catch(() => {})

  const abortWith = async (code: ZipArchiveErrorCode, message: string): Promise<never> => {
    await reader.cancel()
    await writer.abort().catch(() => {})
    return failZip(code, message)
  }

  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      totalBytes += value.byteLength
      if (totalBytes > hardLimit) {
        await abortWith(
          'UNCOMPRESSED_LIMIT_EXCEEDED',
          'ZIP entry exceeds maximum allowed uncompressed size'
        )
      }
      if (
        totalBytes > RATIO_CHECK_MIN_UNCOMPRESSED_BYTES &&
        compressed.byteLength > 0 &&
        totalBytes / compressed.byteLength > maxCompressionRatio
      ) {
        await abortWith(
          'COMPRESSION_RATIO_EXCEEDED',
          'ZIP entry exceeds maximum allowed compression ratio'
        )
      }
      chunks.push(value)
    }
  } catch (error) {
    if (error instanceof ZipArchiveError) throw error
    failZip('INVALID_ARCHIVE', 'Failed to inflate compressed ZIP entry')
  } finally {
    reader.releaseLock()
    await writePromise
  }

  return concatChunks(chunks, totalBytes)
}

function decodeUtf8(
  bytes: Uint8Array,
  start: number,
  length: number,
  errorMessage: string
): string {
  try {
    return textDecoder.decode(bytes.subarray(start, start + length))
  } catch {
    failZip('INVALID_ARCHIVE', errorMessage)
  }
}

type CentralDirectoryRecord = {
  name: string
  isDirectory: boolean
  flags: number
  compressionMethod: number
  crc32: number
  compressedSize: number
  uncompressedSize: number
  localHeaderOffset: number
}

export async function readZipArchive(
  bytes: Uint8Array,
  options: ReadZipOptions = {}
): Promise<ReadZipEntry[]> {
  const maxArchiveBytes = options.maxArchiveBytes ?? DEFAULT_MAX_ARCHIVE_BYTES
  const maxTotalUncompressedBytes =
    options.maxTotalUncompressedBytes ?? DEFAULT_MAX_TOTAL_UNCOMPRESSED_BYTES
  const maxEntryCount = options.maxEntryCount ?? DEFAULT_MAX_ENTRY_COUNT
  const defaultMaxEntryBytes =
    options.maxEntryUncompressedBytes ?? DEFAULT_MAX_ENTRY_UNCOMPRESSED_BYTES
  const maxCompressionRatio = options.maxCompressionRatio ?? DEFAULT_MAX_COMPRESSION_RATIO

  if (bytes.byteLength > maxArchiveBytes) {
    failZip('ARCHIVE_TOO_LARGE', 'ZIP archive exceeds maximum allowed size')
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const eocdOffset = findEocdOffset(bytes, view)
  const totalEntries = view.getUint16(eocdOffset + 10, true)
  const centralDirSize = view.getUint32(eocdOffset + 12, true)
  const centralDirOffset = view.getUint32(eocdOffset + 16, true)

  if (
    view.getUint16(eocdOffset + 4, true) !== 0 ||
    view.getUint16(eocdOffset + 6, true) !== 0 ||
    view.getUint16(eocdOffset + 8, true) !== totalEntries ||
    totalEntries === ZIP64_SENTINEL_16 ||
    centralDirSize === ZIP64_SENTINEL_32 ||
    centralDirOffset === ZIP64_SENTINEL_32
  ) {
    failZip('INVALID_ARCHIVE', 'Multi-disk or ZIP64 archives are not supported')
  }
  if (totalEntries > maxEntryCount) {
    failZip('ENTRY_LIMIT_EXCEEDED', 'ZIP archive contains too many entries')
  }
  if (centralDirOffset + centralDirSize > eocdOffset) {
    failZip('INVALID_ARCHIVE', 'ZIP central directory bounds exceed archive length')
  }

  const records: CentralDirectoryRecord[] = []
  const seenNames = new Set<string>()
  let cdOffset = centralDirOffset
  const cdEnd = centralDirOffset + centralDirSize

  for (let i = 0; i < totalEntries; i++) {
    if (cdOffset + CENTRAL_HEADER_FIXED_SIZE > cdEnd) {
      failZip('INVALID_ARCHIVE', 'Truncated ZIP central directory header')
    }
    if (view.getUint32(cdOffset, true) !== CENTRAL_DIRECTORY_HEADER_SIGNATURE) {
      failZip('INVALID_ARCHIVE', `Invalid central directory signature at ${cdOffset}`)
    }

    const flags = view.getUint16(cdOffset + 8, true)
    const compressionMethod = view.getUint16(cdOffset + 10, true)
    const expectedCrc = view.getUint32(cdOffset + 16, true)
    const compressedSize = view.getUint32(cdOffset + 20, true)
    const uncompressedSize = view.getUint32(cdOffset + 24, true)
    const nameLength = view.getUint16(cdOffset + 28, true)
    const extraLength = view.getUint16(cdOffset + 30, true)
    const commentLength = view.getUint16(cdOffset + 32, true)
    const localHeaderOffset = view.getUint32(cdOffset + 42, true)

    const recordEnd =
      cdOffset + CENTRAL_HEADER_FIXED_SIZE + nameLength + extraLength + commentLength
    if (recordEnd > cdEnd)
      failZip('INVALID_ARCHIVE', 'ZIP central directory record overflows bounds')
    if (
      compressedSize === ZIP64_SENTINEL_32 ||
      uncompressedSize === ZIP64_SENTINEL_32 ||
      localHeaderOffset === ZIP64_SENTINEL_32
    ) {
      failZip('INVALID_ARCHIVE', 'ZIP64 entry fields are not supported')
    }
    if ((flags & ENCRYPTED_FLAG) !== 0) {
      failZip('ENCRYPTED_ENTRY', 'Encrypted ZIP entries are not supported')
    }

    const rawName = decodeUtf8(
      bytes,
      cdOffset + CENTRAL_HEADER_FIXED_SIZE,
      nameLength,
      'Invalid UTF-8 ZIP entry filename'
    )
    const { path: name, isDirectory } = assertSafeZipEntryPath(rawName)
    if (seenNames.has(name)) failZip('DUPLICATE_ENTRY', `Duplicate ZIP entry: ${name}`)
    seenNames.add(name)

    records.push({
      name,
      isDirectory,
      flags,
      compressionMethod,
      crc32: expectedCrc,
      compressedSize,
      uncompressedSize,
      localHeaderOffset,
    })
    cdOffset = recordEnd
  }

  // Validate local headers & ensure local data ranges are non-overlapping and in-bounds.
  const ranges: Array<{ start: number; end: number }> = []
  const dataStarts = new Map<string, number>()

  for (const record of records) {
    const localOffset = record.localHeaderOffset
    if (localOffset + LOCAL_HEADER_FIXED_SIZE > centralDirOffset) {
      failZip('INVALID_ARCHIVE', `Local header out of bounds for ${record.name}`)
    }
    if (view.getUint32(localOffset, true) !== LOCAL_FILE_HEADER_SIGNATURE) {
      failZip('INVALID_ARCHIVE', `Invalid local header signature for ${record.name}`)
    }

    const localFlags = view.getUint16(localOffset + 6, true)
    const localMethod = view.getUint16(localOffset + 8, true)
    const localCrc = view.getUint32(localOffset + 14, true)
    const localCompressedSize = view.getUint32(localOffset + 18, true)
    const localUncompressedSize = view.getUint32(localOffset + 22, true)
    const localNameLength = view.getUint16(localOffset + 26, true)
    const localExtraLength = view.getUint16(localOffset + 28, true)

    const headerEnd = localOffset + LOCAL_HEADER_FIXED_SIZE + localNameLength + localExtraLength
    const dataEnd = headerEnd + record.compressedSize
    if (dataEnd > centralDirOffset) {
      failZip('INVALID_ARCHIVE', `Entry data out of bounds for ${record.name}`)
    }

    const localName = decodeUtf8(
      bytes,
      localOffset + LOCAL_HEADER_FIXED_SIZE,
      localNameLength,
      `Invalid local UTF-8 filename for ${record.name}`
    )
    if (
      localName !== record.name ||
      localMethod !== record.compressionMethod ||
      (localFlags & ENCRYPTED_FLAG) !== 0
    ) {
      failZip('INVALID_ARCHIVE', `Local header mismatch for ${record.name}`)
    }
    if (
      (record.flags & DATA_DESCRIPTOR_FLAG) === 0 &&
      (localCrc !== record.crc32 ||
        localCompressedSize !== record.compressedSize ||
        localUncompressedSize !== record.uncompressedSize)
    ) {
      failZip('INVALID_ARCHIVE', `Local header size/CRC mismatch for ${record.name}`)
    }

    ranges.push({ start: localOffset, end: dataEnd })
    dataStarts.set(record.name, headerEnd)
  }

  ranges.sort((a, b) => a.start - b.start)
  for (let i = 1; i < ranges.length; i++) {
    if (ranges[i].start < ranges[i - 1].end) {
      failZip('INVALID_ARCHIVE', 'Overlapping ZIP entry ranges detected')
    }
  }

  const entries: ReadZipEntry[] = []
  let declaredTotalUncompressed = 0
  let actualTotalUncompressed = 0

  for (const record of records) {
    if (record.isDirectory) {
      if (record.compressedSize !== 0 || record.uncompressedSize !== 0) {
        failZip('INVALID_ARCHIVE', `Directory entry has non-zero size: ${record.name}`)
      }
      continue
    }

    declaredTotalUncompressed += record.uncompressedSize
    if (declaredTotalUncompressed > maxTotalUncompressedBytes) {
      failZip('UNCOMPRESSED_LIMIT_EXCEEDED', 'ZIP archive exceeds maximum total uncompressed size')
    }
    if (options.shouldReadEntry && !options.shouldReadEntry(record.name)) continue

    const maxEntryBytes =
      options.maxEntryUncompressedBytesForPath?.(record.name) ?? defaultMaxEntryBytes
    if (record.uncompressedSize > maxEntryBytes) {
      failZip('UNCOMPRESSED_LIMIT_EXCEEDED', `ZIP entry exceeds size limit: ${record.name}`)
    }
    if (
      record.compressionMethod !== STORE_COMPRESSION_METHOD &&
      record.compressionMethod !== DEFLATE_COMPRESSION_METHOD
    ) {
      failZip(
        'UNSUPPORTED_COMPRESSION',
        `Unsupported ZIP compression method ${record.compressionMethod} for ${record.name}`
      )
    }

    const dataStart = dataStarts.get(record.name)!
    const rawSlice = bytes.subarray(dataStart, dataStart + record.compressedSize)

    let data: Uint8Array<ArrayBuffer>
    if (record.compressionMethod === STORE_COMPRESSION_METHOD) {
      if (record.compressedSize !== record.uncompressedSize) {
        failZip('INVALID_ARCHIVE', `Store entry size mismatch for ${record.name}`)
      }
      if (actualTotalUncompressed + rawSlice.byteLength > maxTotalUncompressedBytes) {
        failZip(
          'UNCOMPRESSED_LIMIT_EXCEEDED',
          'ZIP archive exceeds maximum total uncompressed size'
        )
      }
      data = new Uint8Array(record.compressedSize)
      data.set(rawSlice)
    } else {
      data = await inflateRawBounded(
        rawSlice,
        maxEntryBytes,
        maxTotalUncompressedBytes - actualTotalUncompressed,
        maxCompressionRatio
      )
    }

    if (data.byteLength !== record.uncompressedSize) {
      failZip('INVALID_ARCHIVE', `Uncompressed size mismatch for ${record.name}`)
    }
    if (crc32(data) !== record.crc32) {
      failZip('CRC_MISMATCH', `CRC32 mismatch for ${record.name}`)
    }

    actualTotalUncompressed += data.byteLength
    entries.push({
      name: record.name,
      compressionMethod: record.compressionMethod,
      crc32: record.crc32,
      compressedSize: record.compressedSize,
      uncompressedSize: record.uncompressedSize,
      data,
    })
  }

  return entries
}

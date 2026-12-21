export type ZipArchiveEntry = {
  name: string
  flags: number
  compressionMethod: number
  dosTime: number
  dosDate: number
  crc32: number
  compressedSize: number
  uncompressedSize: number
  data: Uint8Array
}

const LOCAL_FILE_HEADER_SIGNATURE = 0x04034b50
const CENTRAL_DIRECTORY_HEADER_SIGNATURE = 0x02014b50
const END_OF_CENTRAL_DIRECTORY_SIGNATURE = 0x06054b50

const textDecoder = new TextDecoder('utf-8', { fatal: true })

function findEocdOffset(bytes: Uint8Array, view: DataView): number {
  const minOffset = Math.max(0, bytes.byteLength - 22 - 65535)
  for (let offset = bytes.byteLength - 22; offset >= minOffset; offset--) {
    if (view.getUint32(offset, true) === END_OF_CENTRAL_DIRECTORY_SIGNATURE) {
      return offset
    }
  }
  throw new Error('ZIP End of Central Directory signature not found')
}

export function parseZipArchive(bytes: Uint8Array): ZipArchiveEntry[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const eocdOffset = findEocdOffset(bytes, view)

  const totalEntries = view.getUint16(eocdOffset + 10, true)
  const centralDirSize = view.getUint32(eocdOffset + 12, true)
  const centralDirOffset = view.getUint32(eocdOffset + 16, true)

  if (centralDirOffset + centralDirSize > eocdOffset) {
    throw new Error('ZIP central directory bounds exceed archive length')
  }

  const entries: ZipArchiveEntry[] = []
  let offset = centralDirOffset

  for (let i = 0; i < totalEntries; i++) {
    if (view.getUint32(offset, true) !== CENTRAL_DIRECTORY_HEADER_SIGNATURE) {
      throw new Error(`Invalid central directory header signature at offset ${offset}`)
    }

    const flags = view.getUint16(offset + 8, true)
    const compressionMethod = view.getUint16(offset + 10, true)
    const dosTime = view.getUint16(offset + 12, true)
    const dosDate = view.getUint16(offset + 14, true)
    const expectedCrc = view.getUint32(offset + 16, true)
    const compressedSize = view.getUint32(offset + 20, true)
    const uncompressedSize = view.getUint32(offset + 24, true)
    const nameLength = view.getUint16(offset + 28, true)
    const extraLength = view.getUint16(offset + 30, true)
    const commentLength = view.getUint16(offset + 32, true)
    const localHeaderOffset = view.getUint32(offset + 42, true)

    const name = textDecoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLength))
    offset += 46 + nameLength + extraLength + commentLength

    if (view.getUint32(localHeaderOffset, true) !== LOCAL_FILE_HEADER_SIGNATURE) {
      throw new Error(`Invalid local file header signature for ${name}`)
    }

    const localFlags = view.getUint16(localHeaderOffset + 6, true)
    const localCompressionMethod = view.getUint16(localHeaderOffset + 8, true)
    const localDosTime = view.getUint16(localHeaderOffset + 10, true)
    const localDosDate = view.getUint16(localHeaderOffset + 12, true)
    const localCrc = view.getUint32(localHeaderOffset + 14, true)
    const localCompressedSize = view.getUint32(localHeaderOffset + 18, true)
    const localUncompressedSize = view.getUint32(localHeaderOffset + 22, true)
    const localNameLength = view.getUint16(localHeaderOffset + 26, true)
    const localExtraLength = view.getUint16(localHeaderOffset + 28, true)
    const localName = textDecoder.decode(
      bytes.subarray(localHeaderOffset + 30, localHeaderOffset + 30 + localNameLength)
    )

    if (
      localFlags !== flags ||
      localCompressionMethod !== compressionMethod ||
      localDosTime !== dosTime ||
      localDosDate !== dosDate ||
      localCrc !== expectedCrc ||
      localCompressedSize !== compressedSize ||
      localUncompressedSize !== uncompressedSize ||
      localName !== name
    ) {
      throw new Error(`Local file header mismatch for ${name}`)
    }

    const dataStart = localHeaderOffset + 30 + localNameLength + localExtraLength
    const data = bytes.slice(dataStart, dataStart + compressedSize)

    entries.push({
      name,
      flags,
      compressionMethod,
      dosTime,
      dosDate,
      crc32: expectedCrc,
      compressedSize,
      uncompressedSize,
      data,
    })
  }

  return entries
}

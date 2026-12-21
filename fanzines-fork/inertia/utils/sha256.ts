function bytesToHex(bytes: Uint8Array): string {
  let hex = ''
  for (const byte of bytes) {
    hex += byte.toString(16).padStart(2, '0')
  }
  return hex
}

export async function sha256Hex(data: Uint8Array): Promise<string> {
  const subtle = globalThis.crypto?.subtle
  if (!subtle) {
    throw new Error('Web Crypto API (crypto.subtle) is required for SHA-256 hashing')
  }

  let input: ArrayBuffer | Uint8Array<ArrayBuffer>
  if (data.buffer instanceof ArrayBuffer) {
    input =
      data.byteOffset === 0 && data.byteLength === data.buffer.byteLength
        ? data.buffer
        : new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
  } else {
    const copy = new Uint8Array(data.byteLength)
    copy.set(data)
    input = copy
  }

  const digest = await subtle.digest('SHA-256', input)
  return bytesToHex(new Uint8Array(digest))
}

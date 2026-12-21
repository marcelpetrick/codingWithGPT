export function isHeicFile(file: File) {
  return /^image\/hei[cf](-sequence)?$/i.test(file.type) || /\.hei[cf]$/i.test(file.name)
}

export async function decodeHeic(file: File) {
  // One worker per photo releases the decoder's WASM heap after each batch item.
  const worker = new Worker(new URL('../workers/heic.ts', import.meta.url), { type: 'module' })
  let timeout: number | undefined
  try {
    return await new Promise<ImageBitmap>((resolve, reject) => {
      const fail = () => reject(new Error('Could not decode HEIF image'))
      timeout = window.setTimeout(fail, 30_000)
      worker.onerror = fail
      worker.onmessageerror = fail
      worker.onmessage = ({ data }: MessageEvent<ImageBitmap | null>) => {
        if (!data) return fail()
        resolve(data)
      }
      worker.postMessage(file)
    })
  } finally {
    clearTimeout(timeout)
    worker.terminate()
  }
}

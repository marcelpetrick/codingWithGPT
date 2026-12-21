import libheif from 'libheif-js/libheif-wasm/libheif-bundle.mjs'

// Allow 48 MP phone photos, but bound the RGBA allocation before decoding.
const MAX_PIXELS = 50_000_000

async function decode(file: File) {
  const { HeifDecoder } = libheif()
  const images = new HeifDecoder().decode(new Uint8Array(await file.arrayBuffer()))
  const image = images.find((frame) => frame.is_primary()) ?? images[0]
  if (!image) throw new Error('No HEIF image found')

  const width = image.get_width()
  const height = image.get_height()
  if (width <= 0 || height <= 0 || width * height > MAX_PIXELS) {
    throw new Error('Unsupported HEIF dimensions')
  }

  const pixels = await new Promise<ImageData | null>((resolve) => {
    image.display(new ImageData(width, height), resolve)
  })
  if (!pixels) throw new Error('HEIF decoding failed')
  return createImageBitmap(pixels)
}

// libheif's display callback never runs if its internal async decode rejects.
self.onunhandledrejection = (event) => {
  event.preventDefault()
  self.postMessage(null)
}

self.onmessage = async ({ data }: MessageEvent<File>) => {
  try {
    const bitmap = await decode(data)
    self.postMessage(bitmap, { transfer: [bitmap] })
  } catch {
    self.postMessage(null)
  }
}

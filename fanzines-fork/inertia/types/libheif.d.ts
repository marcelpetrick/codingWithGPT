// The bundled ESM build exposes a high-level decoder absent from libheif's C API types.
declare module 'libheif-js/libheif-wasm/libheif-bundle.mjs' {
  interface HeifImage {
    is_primary(): boolean
    get_width(): number
    get_height(): number
    display(target: ImageData, callback: (pixels: ImageData | null) => void): void
  }

  export default function libheif(): {
    HeifDecoder: new () => { decode(bytes: Uint8Array): HeifImage[] }
  }
}

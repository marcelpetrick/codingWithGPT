import { parse } from 'node:path/posix'
import string from '@adonisjs/core/helpers/string'
import type { HttpContext } from '@adonisjs/core/http'
import logger from '@adonisjs/core/services/logger'
import { urlFor } from '@adonisjs/core/services/url_builder'
import drive from '@adonisjs/drive/services/main'
import { R2_CACHED_SIGNED_URL_MIN_SECONDS } from '#config/drive'
import type ImagePayload from '#fanzine/image_payload'
import env from '#start/env'
import { ASSET_EXT_TO_MIME } from '../../shared/fanzine/image_mime.js'

export default class ZineImage {
  static get usesR2() {
    return env.get('DRIVE_DISK') === 'r2'
  }

  static forAsset(userId: number, payload: ImagePayload) {
    return new ZineImage(
      `zine-assets/${userId}/${string.uuid()}.${payload.extension()}`,
      payload.mimeType()
    )
  }

  static forCover(userId: number, payload: ImagePayload) {
    return new ZineImage(
      `zine-covers/${userId}/${string.uuid()}.${payload.extension()}`,
      payload.mimeType()
    )
  }

  static forPublished(
    publicId: string,
    kind: 'cover' | 'og',
    version: number,
    payload: ImagePayload
  ) {
    return new ZineImage(
      `zine-published/${publicId}/${kind}-v${version}-${string.random(6)}.${payload.extension()}`,
      payload.mimeType()
    )
  }

  constructor(
    readonly key: string,
    private readonly mimeType?: string
  ) {}

  cacheToken() {
    return parse(this.key).name
  }

  publishedCoverUrl(publicId: string) {
    return urlFor('published_zine_covers.show', { publicId }, { qs: { v: this.cacheToken() } })
  }

  socialCardUrl(publicId: string, baseUrl: string) {
    return urlFor(
      'published_zine_og_images',
      { publicId },
      { prefixUrl: baseUrl, qs: { v: this.cacheToken() } }
    )
  }

  contentType() {
    if (this.mimeType) return this.mimeType
    const ext = parse(this.key).ext.slice(1).toLowerCase()
    return ASSET_EXT_TO_MIME[ext] ?? 'image/png'
  }

  async store(payload: ImagePayload) {
    await drive.use().put(this.key, payload.bytes(), {
      contentType: payload.mimeType(),
      visibility: 'private',
    })
    return this
  }

  assetCopyKey(userId: number) {
    return `zine-assets/${userId}/${string.uuid()}${parse(this.key).ext}`
  }

  async copyAsset(userId: number) {
    const key = this.assetCopyKey(userId)
    await this.#copyTo(key)
    return new ZineImage(key)
  }

  async copyForCover(userId: number): Promise<string | null> {
    if (!(await drive.use().exists(this.key))) return null
    const ext = parse(this.key).ext.slice(1) || 'webp'
    const copiedKey = `zine-covers/${userId}/${string.uuid()}.${ext}`
    await this.#copyTo(copiedKey)
    return copiedKey
  }

  async #copyTo(key: string) {
    try {
      await drive.use().copy(this.key, key)
    } catch (error) {
      // Drive may have written the new object before the request failed.
      await new ZineImage(key).deleteQuietly('failed to discard interrupted image copy')
      throw error
    }
  }

  async deleteQuietly(logMessage: string) {
    try {
      await drive.use().delete(this.key)
    } catch (error) {
      logger.error({ err: error, key: this.key }, logMessage)
    }
  }

  async signedUrl(
    options: { expiresIn: string | number; ResponseCacheControl: string } = {
      expiresIn: R2_CACHED_SIGNED_URL_MIN_SECONDS,
      ResponseCacheControl: 'private, max-age=300',
    }
  ) {
    if (!ZineImage.usesR2) return null

    return drive.use('r2').getSignedUrl(this.key, {
      ...options,
      contentType: this.contentType(),
    })
  }

  async serveAsset(response: HttpContext['response']) {
    response.header('X-Content-Type-Options', 'nosniff')
    response.header('Content-Security-Policy', "default-src 'none'; sandbox")
    response.header('Cross-Origin-Resource-Policy', 'same-origin')
    return this.serve(response, 'private, no-store')
  }

  async servePrivateCover(response: HttpContext['response']) {
    response.header('X-Content-Type-Options', 'nosniff')
    response.header('Cross-Origin-Resource-Policy', 'same-origin')
    return this.serve(response, 'private, no-store')
  }

  async servePublishedCover(response: HttpContext['response'], localCacheControl: string) {
    response.header('X-Content-Type-Options', 'nosniff')
    response.header('Cross-Origin-Resource-Policy', 'cross-origin')
    return this.serve(response, localCacheControl)
  }

  async serve(response: HttpContext['response'], localCacheControl: string) {
    // A redirect is followed immediately, even for an old share link.
    const signed = await this.signedUrl({
      expiresIn: '1 min',
      ResponseCacheControl: 'private, no-store',
    })
    if (signed) {
      response.header('Cache-Control', 'private, no-store')
      // flow-allow response.md: image clients and crawlers need a plain HTTP redirect with the exact signed query.
      return response.status(302).location(signed)
    }

    const disk = drive.use('fs')
    if (!(await disk.exists(this.key))) return response.status(404)

    response.header('Content-Type', this.contentType())
    response.header('Cache-Control', localCacheControl)
    return response.stream(await disk.getStream(this.key))
  }
}

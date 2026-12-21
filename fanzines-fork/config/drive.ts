import { resolve } from 'node:path'
import string from '@adonisjs/core/helpers/string'
import { GetObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import env from '#start/env'
import app from '@adonisjs/core/services/app'
import { defineConfig, services } from '@adonisjs/drive'

export const R2_CACHED_SIGNED_URL_MIN_SECONDS = 15 * 60

const driveConfig = defineConfig({
  default: env.get('DRIVE_DISK'),
  services: {
    fs: services.fs({
      location: resolve(app.makePath(), env.get('DRIVE_LOCATION') ?? 'storage'),
      serveFiles: false,
      visibility: 'private',
    }),
    r2: services.s3({
      endpoint: env.get('R2_ENDPOINT'),
      bucket: env.get('R2_BUCKET')!,
      credentials: async () => ({
        accessKeyId: env.get('R2_ACCESS_KEY_ID')!,
        secretAccessKey: env.get('R2_SECRET_ACCESS_KEY')!.release(),
      }),
      region: 'auto',
      forcePathStyle: true,
      supportsACL: false,
      visibility: 'private',
      requestChecksumCalculation: 'WHEN_REQUIRED',
      urlBuilder: {
        generateSignedURL(_key, input, client, ttl = '30 mins') {
          const expiresIn = string.seconds.parse(ttl)
          const signingDate = new Date()
          // Reuse the same browser cache key for five minutes. Short redirects always sign now.
          if (expiresIn >= R2_CACHED_SIGNED_URL_MIN_SECONDS) {
            signingDate.setUTCMinutes(Math.floor(signingDate.getUTCMinutes() / 5) * 5, 0, 0)
          }
          return getSignedUrl(client, new GetObjectCommand(input), { expiresIn, signingDate })
        },
      },
    }),
  },
})

export default driveConfig

declare module '@adonisjs/drive/types' {
  export interface DriveDisks extends InferDriveDisks<typeof driveConfig> {}
}

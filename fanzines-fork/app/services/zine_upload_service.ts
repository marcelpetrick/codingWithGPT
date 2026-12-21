import type { I18n } from '@adonisjs/i18n'
import type User from '#models/user'
import type { ImageUpload } from '#validators/zine_asset'
import drive from '@adonisjs/drive/services/main'
import type ImagePayload from '#fanzine/image_payload'
import ZineImage from '#fanzine/zine_image'
import ZineAsset from '#models/zine_asset'

export default class ZineUploadService {
  async reserve(user: User, image: ImagePayload, payload: ImageUpload, i18n: I18n) {
    // Hash the canonical bytes before obtaining SQLite's write lock.
    image.sha256()
    const message = i18n.t('zines.errors.storageQuotaExceeded')
    let uploaded: ZineImage | undefined
    const reserve = () =>
      ZineAsset.writeTransaction((trx) =>
        ZineAsset.reserveUpload(user, image, payload, message, trx, uploaded)
      )

    try {
      let result = await reserve()
      // Recheck the destination under the write lock after Drive I/O.
      while ('needsUpload' in result) {
        uploaded ??= await ZineImage.forAsset(user.id, image).store(image)
        result = await reserve()
      }

      // Leave only unused keys for cleanup, including on a failed repair.
      if (result.created) uploaded = undefined
      if (!result.created && result.key && !(await drive.use().exists(result.key))) {
        await new ZineImage(result.key, image.mimeType()).store(image)
      }
      return result
    } finally {
      await uploaded?.deleteQuietly('failed to discard unused zine asset upload')
    }
  }
}

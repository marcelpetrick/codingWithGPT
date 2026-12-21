import type { I18n } from '@adonisjs/i18n'
import type User from '#models/user'
import { DateTime } from 'luxon'
import FontFile from '#models/font_file'
import ZineAsset from '#models/zine_asset'
import FanzineDocument from '#fanzine/fanzine_document'
import ZineImage from '#fanzine/zine_image'
import RequestLocale from '#http/request_locale'
import Zine from '#models/zine'
import { MAX_TITLE_LENGTH } from '#values/zine_limits'

export default class ZineDuplicationService {
  async duplicate(
    user: User,
    source: Zine,
    uiI18n: I18n,
    handoffKey: string,
    expectedVersion: number
  ) {
    const existing = await Zine.findCreation(user, handoffKey)
    if (existing) return { zine: existing, created: false }
    const changed = uiI18n.t('zines.errors.duplicateChanged')
    source.assertVersion(expectedVersion, changed)

    const copyI18n = RequestLocale.fromOptional(source.locale)?.i18n() ?? uiI18n
    const baseTitle = source.title.trim() || copyI18n.t('zines.untitled')
    const copyTitle = copyI18n
      .t('zines.copyTitle', { title: baseTitle })
      .trim()
      .slice(0, MAX_TITLE_LENGTH)
    const missingImage = uiI18n.t('zines.errors.missingImage')
    const files = await ZineAsset.draftFiles(source, missingImage)
    const clonedDoc = FanzineDocument.parse(source.document)
      .withVerifiedAssets(files, missingImage)
      .withTitle(copyTitle)
    const copies: { sha256: string; image: ZineImage }[] = []
    const copiedCoverKey = source.coverKey
      ? await new ZineImage(source.coverKey).copyForCover(user.id)
      : null

    let created = false
    try {
      for (const file of files) {
        const image = await new ZineImage(file.storageKey).copyAsset(user.id)
        copies.push({ sha256: file.sha256, image })
      }
      const result = await ZineAsset.writeTransaction(async (trx) => {
        // A concurrent retry may have committed while Drive was copying the images.
        const replay = await Zine.findCreation(user, handoffKey, trx)
        if (replay) return { zine: replay, created: false }

        await source.assertCurrent(trx, changed)
        const before = await user.storageBytes(trx)
        const copy = await user
          .useTransaction(trx)
          .related('zines')
          .create({
            handoffKey,
            ownedImagesAt: DateTime.now(),
            title: copyTitle,
            format: source.format,
            paperSize: source.paperSize,
            locale: source.locale,
            schemaVersion: source.schemaVersion,
            version: 1,
            document: clonedDoc.toValue(),
            elementCount: clonedDoc.elementCount(),
            filledPageCount: clonedDoc.filledPageCount(),
            coverKey: copiedCoverKey,
            coverBytes: copiedCoverKey ? source.coverBytes : null,
          })
        await ZineAsset.attachCopies(copy, copies, trx)
        await FontFile.copyReferences(source, copy, trx)
        await user.checkStorage(before, uiI18n.t('zines.errors.storageQuotaExceeded'), trx)
        return { zine: copy, created: true }
      })
      created = result.created
      return result
    } finally {
      if (!created) {
        if (copiedCoverKey)
          await new ZineImage(copiedCoverKey).deleteQuietly('failed to rollback duplicated cover')
        await Promise.all(
          copies.map(({ image }) => image.deleteQuietly('failed to rollback duplicated image'))
        )
      }
    }
  }
}

import { DateTime } from 'luxon'
import ace from '@adonisjs/core/services/ace'
import { urlFor } from '@adonisjs/core/services/url_builder'
import type { TestContext } from '@japa/runner/core'
import { useFakeDisk } from '#tests/helpers/drive'
import { timeTravel } from '@japa/runner'
import MigrateZineImages from '#commands/migrate_zine_images'
import {
  grantProAnnual,
  seedAssetsSummingToBytes,
  seedDraftZinesForUser,
} from '#tests/helpers/entitlement_fixtures'
import { library } from '#tests/helpers/image_quota'
import { setupLegacyImage } from '#tests/helpers/r2_images'
import { createSolidPngBytes, sizedPng } from '#tests/helpers/zine_fixtures'
import type { Data } from '../../.adonisjs/client/data.js'

export async function applyImageMigration() {
  const command = await ace.create(MigrateZineImages, ['--apply'])
  await command.exec()
  command.assertSucceeded()
  return command
}

export async function setupMigratedPair() {
  const owner = await library()
  const first = await setupLegacyImage(owner)
  const second = await setupLegacyImage(owner)
  await applyImageMigration()
  return { owner, first, second }
}

export async function setupMigratedLibraryAcrossBatches() {
  const owner = await library()
  const first = await setupLegacyImage(owner)
  for (const index of Array(99).keys()) {
    await setupLegacyImage(owner, { photo: createSolidPngBytes(index + 1, 2, 3) })
  }
  const photo = createSolidPngBytes(100, 2, 3)
  const last = await setupLegacyImage(owner, { photo })
  await applyImageMigration()
  timeTravel('25h')
  return { owner, first, last, photo }
}

export async function setupOverLimitLibrary({ scenario }: { scenario: string }) {
  const owner = await library()
  if (scenario === 'downgrade') {
    await grantProAnnual(owner.user, { currentPeriodEnd: DateTime.now().plus({ minutes: 1 }) })
  }
  const photo = sizedPng(2)
  const { id, hash } = await setupLegacyImage(owner, { photo })
  const sibling = await setupLegacyImage(owner, { photo })
  await seedAssetsSummingToBytes(owner.user, 47 * 1024 * 1024)
  const published = await owner.publish(id)
  const { data } = (await published.json()) as { data: Data.ZinePublication }
  const reader = new URL(
    urlFor('published_zine_assets.show', { publicId: data.publicId, sha256: hash }),
    process.env.APP_URL
  )
  await applyImageMigration()
  timeTravel('2m')
  return { owner, id, hash, sibling, photo, reader }
}

export async function setupSharedPhotoAccess() {
  const owner = await library()
  const draft = await setupLegacyImage(owner)
  const published = await setupLegacyImage(owner)
  const previous = await setupLegacyImage(owner)
  const publishPhotoOnly = async (id: number) => {
    const result = await owner.publish(id)
    if (!result.ok) throw new Error(await result.text())
    const { data } = (await result.json()) as { data: Data.ZinePublication }
    const edit = await owner.save(undefined, id)
    if (!edit.ok) throw new Error(await edit.text())
    return urlFor('published_zine_assets.show', { publicId: data.publicId, sha256: draft.hash })
  }
  const livePath = await publishPhotoOnly(published.id)
  const privatePath = await publishPhotoOnly(previous.id)
  await owner.retainPreviousPublication(previous.id)
  return {
    storageKey: draft.storageKey,
    editor: () => owner.readImage(draft.id, draft.hash),
    reader: () => fetch(new URL(livePath, process.env.APP_URL)),
    privatePreview: () => owner.request(privatePath, 'GET'),
    guestPreview: () => fetch(new URL(privatePath, process.env.APP_URL)),
    editedDraft: () => owner.readImage(published.id, draft.hash),
  }
}

export async function visitMigratedLibrary({ browserContext, visit, route }: TestContext) {
  useFakeDisk()
  const owner = await library()
  await grantProAnnual(owner.user)
  const photo = sizedPng(2)
  await setupLegacyImage(owner, { photo })
  await seedDraftZinesForUser(owner.user, 17)
  await setupLegacyImage(owner, { photo })
  const pending = await owner.uploadBytes(sizedPng(1))
  if (!pending.ok) throw new Error(await pending.text())
  await applyImageMigration()
  await browserContext.loginAs(owner.user)
  const page = await visit(route('localized.zines.index', { locale: 'en' }))
  await page.setViewportSize({ width: 390, height: 844 })
  return page
}

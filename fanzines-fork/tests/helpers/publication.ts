import type { TestContext } from '@japa/runner/core'
import { useFakeDisk } from '#tests/helpers/drive'
import string from '@adonisjs/core/helpers/string'
import { urlFor } from '@adonisjs/core/services/url_builder'
import { library } from '#tests/helpers/image_quota'
import { extractInertiaPageFromHtml } from '#tests/helpers/entitlement_fixtures'
import {
  TINY_PNG_BYTES,
  createSampleZineDocument,
  setupPublishedZine,
  sizedPng,
} from '#tests/helpers/zine_fixtures'
import type { Data } from '../../.adonisjs/client/data.js'

export async function readAsGuest(link: string) {
  const origin = `http://${process.env.HOST}:${process.env.PORT}`
  const { pathname, search } = new URL(link, origin)
  const reader = await fetch(origin + pathname + search, { redirect: 'manual' })
  if (reader.status !== 200) throw new Error(`Reader returned ${reader.status}`)
  const { props } = extractInertiaPageFromHtml<{
    publication: Data.ZinePublication.Variants['forReader']
  }>(await reader.text())
  return props.publication
}

export function publicationForm(title: string, image: Uint8Array = TINY_PNG_BYTES) {
  const form = new FormData()
  form.set('title', title)
  const png = new Blob([new Uint8Array(image)], { type: 'image/png' })
  form.set('cover', png, 'cover.png')
  form.set('ogImage', png, 'og.png')
  return form
}

export async function setupPreviousPublication() {
  useFakeDisk()
  const owner = await library()
  const session = string.uuid()
  const first = await owner.upload('png', session)
  const second = await owner.uploadBytes(sizedPng(2), 'previous.png', 'image/png', session)
  const { data: shared } = (await first.json()) as { data: Data.ZineAsset }
  const { data: unique } = (await second.json()) as { data: Data.ZineAsset }
  const document = createSampleZineDocument({ assetSha256: shared.sha256 })
  const previous = createSampleZineDocument({ assetSha256: unique.sha256 })
  document.pages[1].elements.push({ ...previous.pages[0].elements[1], id: 'previous-photo' })
  Object.assign(document.assets, previous.assets)
  const form = new FormData()
  form.set('uploadSession', session)
  form.set('document', JSON.stringify(document))
  const saved = await owner.request(urlFor.post('zines.store').url, 'POST', form)
  const {
    data: { id },
  } = (await saved.json()) as { data: Data.Zine }
  const details = publicationForm('First edition')
  details.set('allowDownloadFanzine', 'true')
  const published = await owner.publish(id, details)
  const { data: publication } = (await published.json()) as {
    data: Data.ZinePublication.Variants['forSharing']
  }
  await owner.retainPreviousPublication(id)
  const edited = await owner.save(shared.sha256, id)
  if (!edited.ok) throw new Error(await edited.text())
  return { owner, id, shared, unique, publication }
}

export async function setupPublishedPhoto() {
  useFakeDisk()
  const owner = await library()
  const { id, hash } = await owner.createImageDraft()
  const form = new FormData()
  form.set('allowDownloadFanzine', 'true')
  const result = await owner.publish(id, form)
  const { data } = (await result.json()) as { data: { publicId: string } }
  return { owner, id, hash, publicId: data.publicId }
}

export async function saveOwnerRemix({ browserContext, visit, route }: TestContext) {
  useFakeDisk()
  const { author, zine, publication } = await setupPublishedZine({ allowDownloadFanzine: true })
  await browserContext.loginAs(author)
  const reader = route('published_zines.show', { publicId: publication.publicId })
  const original = route('localized.zines.edit', { locale: 'en', id: zine.id })
  const draft = await visit(original)
  await draft.getByTestId('editor-title-input').fill('Private revisions')
  await draft.keyboard.press('Control+s')
  await draft.assertText(draft.getByTestId('cloud-save-status'), 'Saved')

  const page = await visit(reader)
  await page.assertVisible(page.getByTestId('reader-page-front-cover'))
  await page.assertVisible(page.getByRole('link', { name: 'Edit', exact: true }))
  await page.getByRole('button', { name: 'Remix', exact: true }).click()
  await page.assertInputValue(page.getByTestId('editor-title-input'), publication.title)
  await page.getByTestId('editor-title-input').fill('New edition')
  await page.getByTestId('page-tile-p1').click()
  await page.getByRole('button', { name: 'Text', exact: true }).click()
  const text = page.getByLabel('Edit the zine text', { exact: true })
  await text.fill('New second page')
  await text.press('Control+Enter')
  await page.assertPathMatches(/^\/en\/zines\/\d+\/edit$/)
  await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
  return { page, reader, original, publication }
}

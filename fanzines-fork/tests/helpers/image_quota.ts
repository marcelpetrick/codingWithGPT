import { ZinePublicationStatus } from '#values/zine_publication_status'
import db from '@adonisjs/lucid/services/db'
import string from '@adonisjs/core/helpers/string'
import { urlFor } from '@adonisjs/core/services/url_builder'
import { extractInertiaPageFromHtml } from '#tests/helpers/entitlement_fixtures'
import {
  TINY_PNG_BYTES,
  createJpegWithExifBytes,
  createSampleZineDocument,
  signInTestUser,
} from '#tests/helpers/zine_fixtures'
import type { Data } from '../../.adonisjs/client/data.js'

const origin = `http://${process.env.HOST}:${process.env.PORT}`

export async function status(request: Promise<Response>) {
  const response = await request
  return response.status
}

export function copyId(usage: Data.LibraryQuota, original: number) {
  const others = Object.keys(usage.projects)
    .map(Number)
    .filter((id) => id !== original)
  if (others.length !== 1) throw new Error('Expected exactly one other fanzine with images')
  return others[0]
}

export async function library(email = 'quota@example.com') {
  const { headers, user } = await signInTestUser(origin, email)
  const request = (path: string, method: string, body?: FormData) =>
    fetch(origin + path, { method, headers, body, redirect: 'manual' })

  const readPage = (path: string) =>
    fetch(origin + path, {
      headers: { Cookie: headers.Cookie, Accept: 'text/html' },
      redirect: 'manual',
    })

  const session = string.uuid()
  function uploadBytes(
    bytes: Uint8Array,
    filename = 'dot.png',
    mimeType = 'image/png',
    editor = session,
    zineId?: number,
    replacementVersion?: number
  ) {
    const form = new FormData()
    form.append('uploadSession', editor)
    if (zineId) form.append('zineId', String(zineId))
    if (replacementVersion) form.append('replacementVersion', String(replacementVersion))
    form.append('file', new Blob([new Uint8Array(bytes)], { type: mimeType }), filename)
    return request(urlFor.post('zine_assets.store').url, 'POST', form)
  }

  function upload(format: 'png' | 'jpeg' = 'png', editor = session, zineId?: number) {
    if (format === 'jpeg') {
      return uploadBytes(createJpegWithExifBytes(), 'other.jpg', 'image/jpeg', editor, zineId)
    }
    return uploadBytes(TINY_PNG_BYTES, 'dot.png', 'image/png', editor, zineId)
  }

  function uploadForCopy(id: number, editor: string, key: string) {
    const form = new FormData()
    form.set('uploadSession', key)
    form.set('source[id]', String(id))
    form.set('source[editor]', editor)
    form.set('file', new Blob([TINY_PNG_BYTES], { type: 'image/png' }), 'photo.png')
    return request(urlFor.post('zine_assets.store').url, 'POST', form)
  }

  function save(
    hash?: string,
    id?: number,
    version = 1,
    editor?: string,
    cover?: Blob,
    handoffKey?: string
  ) {
    const form = new FormData()
    if (editor || hash) form.append('uploadSession', editor ?? handoffKey ?? session)
    if (handoffKey && !id) form.append('handoffKey', handoffKey)
    if (cover) form.append('cover', cover, 'cover.png')
    form.append('document', JSON.stringify(createSampleZineDocument({ assetSha256: hash })))
    if (!id) return request(urlFor.post('zines.store').url, 'POST', form)
    form.append('expectedVersion', String(version))
    return request(urlFor.patch('zines.update', { id }).url, 'PATCH', form)
  }

  function removeVersion(id: number, revision: number, target?: 'previous' | 'live') {
    const body = new FormData()
    if (target) body.set('target', target)
    body.set('expectedRevision', String(revision))
    body.set('confirmRemoval', 'true')
    return request(urlFor.delete('zine_publications.destroy', { zine_id: id }).url, 'DELETE', body)
  }

  async function quota() {
    const page = await readPage(urlFor('zines.index'))
    return extractInertiaPageFromHtml<{ quota: Data.LibraryQuota }>(await page.text()).props.quota
  }

  async function imageKey(id: number, sha256: string) {
    const file = await db
      .from('zine_asset_files')
      .where('user_id', user.id)
      .where('zine_id', id)
      .where('sha256', sha256)
      .firstOrFail()
    return String(file.storage_key)
  }

  async function createImageDraft(photo: Uint8Array = TINY_PNG_BYTES) {
    const key = string.uuid()
    const uploadResult = await uploadBytes(photo, 'dot.png', 'image/png', key)
    const { data: image } = (await uploadResult.json()) as { data: Data.ZineAsset }
    const saved = await save(image.sha256, undefined, 1, key)
    const { data: draft } = (await saved.json()) as { data: { id: number } }
    return {
      hash: image.sha256,
      bytes: image.bytes.raw,
      id: draft.id,
    }
  }

  return {
    user,
    upload,
    uploadForCopy,
    uploadBytes,
    save,
    quota,
    createImageDraft,
    imageKey,
    readPage,
    request,
    readImage: (id: number, sha256: string) =>
      request(urlFor('zine_draft_assets.show', { zine_id: id, sha256 }), 'GET'),
    destroy: (id: number) => request(urlFor.delete('zines.destroy', { id }).url, 'DELETE'),
    releaseUpload: (id: number, editor: string) =>
      request(
        urlFor.delete('zine_upload_reservations.destroy', { zine_id: id, editor }).url,
        'DELETE'
      ),
    publish: (id: number, body = new FormData(), { version = 1, revision = 0 } = {}) => {
      body.set('expectedVersion', String(version))
      body.set('expectedRevision', String(revision))
      return request(urlFor.post('zine_publications.store', { zine_id: id }).url, 'POST', body)
    },
    // flow-allow flow-design-tests: only the previous release could create a retained private copy.
    retainPreviousPublication: (id: number) =>
      user
        .related('zinePublications')
        .query()
        .where('zineId', id)
        .update({
          status: ZinePublicationStatus.UNPUBLISHED,
          previousVersionRevision: db.raw('revision'),
        }),
    removePrevious: (id: number, revision: number) => removeVersion(id, revision, 'previous'),
    unpublish: (id: number, revision = 1, target?: 'live') => removeVersion(id, revision, target),
    duplicate: (id: number, version = 1, key = string.uuid()) => {
      const form = new FormData()
      form.set('expectedVersion', String(version))
      form.set('handoffKey', key)
      return request(urlFor.post('zine_duplicates.store', { id }).url, 'POST', form)
    },
  }
}

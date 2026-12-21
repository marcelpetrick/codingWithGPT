import { urlFor } from '@adonisjs/core/services/url_builder'
import drive from '@adonisjs/drive/services/main'
import { TINY_PNG_BYTES } from '#tests/helpers/zine_fixtures'
import type { Data } from '../../.adonisjs/client/data.js'
import { status } from '#tests/helpers/image_quota'
import string from '@adonisjs/core/helpers/string'
import {
  grantProAnnual,
  extractInertiaPageFromHtml,
  seedAssetsSummingToBytes,
} from '#tests/helpers/entitlement_fixtures'
import { test, timeTravel } from '@japa/runner'
import { sha256Hex } from '../../inertia/utils/sha256.js'
import testUtils from '@adonisjs/core/services/test_utils'
import limiter from '@adonisjs/limiter/services/main'
import { useFakeDisk } from '#tests/helpers/drive'
import Role from '#models/role'
import { readAsGuest } from '#tests/helpers/publication'
import { FREE_MAX_ASSET_BYTES_PER_USER } from '#values/zine_limits'
import {
  cloudFonts,
  competingFontEdits,
  concurrentFontRetries,
  tryInvalidFontEdit,
  tryLegacyChecksumEdit,
  fullFontStaging,
  legacyLibraryFont,
  localizedFont,
  replaceDraftFont,
  stageDraftReplacement,
  rejectedFontEdit,
  removeLibraryFaceFromDraft,
  republishWithPrivateFont,
} from '#tests/helpers/cloud_fonts'
import { bold, namedFont, regular } from '#tests/helpers/my_fonts'

test.group('Private cloud fonts', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(() => () => limiter.clear(['memory']))

  test('a cloud fanzine keeps the exact library face and notices', async ({ assert }) => {
    useFakeDisk()
    const owner = await cloudFonts()
    assert.equal(await status(owner.add(regular)), 200)
    const saved = await owner.saveFonts()
    assert.equal(saved.status, 200)
    const { data } = (await saved.json()) as { data: { id: number } }
    const reopened = await owner.readDraft(data.id)
    assert.deepEqual(
      ((await reopened.json()) as { data: { document: unknown } }).data.document,
      owner.document
    )
  })

  test('a library face with decomposed accents can be saved using its displayed names', async ({
    assert,
  }) => {
    useFakeDisk()
    const bytes = namedFont('Cafe\u0301', 'Le\u0301ger')
    const owner = await cloudFonts({ bytes })
    assert.equal(await status(owner.add(bytes)), 200)
    const [library] = await owner.fonts()
    const face = owner.document.fonts[owner.digest]
    face.family = library.family
    face.style = library.style
    assert.equal(await status(owner.saveFonts()), 200)
  })

  test('a complete localized name pair can be staged and saved despite an unpaired English style', async ({
    assert,
  }) => {
    useFakeDisk()
    const owner = await cloudFonts({ bytes: localizedFont() })
    owner.document.fonts[owner.digest].style = 'Normal'
    assert.equal(await status(owner.stage()), 204)
    assert.equal(await status(owner.saveFonts()), 200)
  })

  test('a style from a different language cannot be paired with the only family', async ({
    assert,
  }) => {
    useFakeDisk()
    const owner = await cloudFonts({ bytes: localizedFont() })
    assert.equal(await status(owner.stage()), 204)
    assert.equal(await status(owner.saveFonts()), 422)
  })

  test('a file enrolled under the old typographic family is still a duplicate', async ({
    assert,
  }) => {
    const { owner, bytes } = await legacyLibraryFont()
    const result = await owner.add(bytes)
    assert.deepEqual(await result.json(), { data: { result: 'duplicate' } })
  })

  test('a previously enrolled typographic family can still use its legacy style', async ({
    assert,
  }) => {
    const { owner } = await legacyLibraryFont()
    const [library] = await owner.fonts()
    owner.document.fonts[owner.digest].family = library.family
    assert.equal(await status(owner.saveFonts()), 200)
  })

  test('an unaligned font accepted by My fonts can be saved in a draft', async ({ assert }) => {
    useFakeDisk()
    const bytes = Buffer.concat([regular, Buffer.alloc(1)])
    const owner = await cloudFonts({ bytes })
    assert.equal(await status(owner.add(bytes)), 200)
    assert.equal(await status(owner.saveFonts()), 200)
  })

  test('the owner can reopen a private bundled face without enrolling it', async ({ assert }) => {
    useFakeDisk()
    const owner = await cloudFonts()
    assert.equal(await status(owner.stage()), 204)
    const saved = await owner.saveFonts()
    assert.equal(saved.status, 200)
    const { data } = (await saved.json()) as { data: { id: number } }
    const font = await owner.readFont(data.id)
    assert.equal(font.status, 200)
    assert.equal(font.headers.get('cache-control'), 'private, no-store')
    assert.equal(font.headers.get('x-content-type-options'), 'nosniff')
    assert.equal(font.headers.get('cross-origin-resource-policy'), 'same-origin')
    assert.isTrue(regular.equals(Buffer.from(await font.arrayBuffer())))
  })

  test('saving bundled bytes never enrolls a library face', async ({ assert }) => {
    useFakeDisk()
    const owner = await cloudFonts()
    await owner.create()
    assert.isEmpty(await owner.fonts())
  })

  test('removing the final use releases the charged bytes', async ({ assert }) => {
    useFakeDisk()
    const owner = await cloudFonts()
    const id = await owner.create()
    assert.equal(await owner.usage(), regular.length)
    assert.equal(await status(owner.save(undefined, id)), 200)
    assert.equal(await owner.usage(), 0)
  })

  test('replacing a private face revokes its previous draft URL', async ({ assert }) => {
    const { owner, id } = await replaceDraftFont()
    assert.equal(await status(owner.readFont(id)), 404)
  })

  test('replacing a private face serves the new bytes', async ({ assert }) => {
    const { owner, id, digest } = await replaceDraftFont()
    const font = await owner.readFont(id, digest)
    assert.isTrue(bold.equals(Buffer.from(await font.arrayBuffer())))
  })

  test('replacing a private face charges only the replacement', async ({ assert }) => {
    const { owner } = await replaceDraftFont()
    assert.equal(await owner.usage(), bold.length)
  })

  test('a second cloud fanzine keeps the shared face after the first is deleted', async ({
    assert,
  }) => {
    useFakeDisk()
    const owner = await cloudFonts()
    const id = await owner.create()
    assert.equal(await status(owner.duplicate(id)), 302)
    assert.equal(await owner.usage(), regular.length)
    assert.equal(await status(owner.destroy(id)), 302)
    assert.equal(await status(owner.readDraft(id)), 404)
    const page = await owner.readPage(urlFor('zines.index'))
    const { props } = extractInertiaPageFromHtml<{
      zines: { data: Data.Zine.Variants['forLibrary'][] }
    }>(await page.text())
    const copy = await owner.readFont(props.zines.data[0].id)
    assert.isTrue(regular.equals(Buffer.from(await copy.arrayBuffer())))
  })

  test('a different account cannot read a draft face even with the same library bytes', async ({
    assert,
  }) => {
    useFakeDisk()
    const owner = await cloudFonts()
    const id = await owner.create()
    const other = await cloudFonts({ email: 'other@example.com' })
    await other.add(regular)
    assert.equal(await status(other.readFont(id)), 404)
  })

  test('the draft owner cannot bypass the admin preview permission', async ({ assert }) => {
    useFakeDisk()
    const owner = await cloudFonts()
    const id = await owner.create()
    const path = urlFor('admin_zine_fonts.show', { zine_id: id, sha256: owner.digest })
    assert.equal(await status(owner.request(path, 'GET')), 403)
  })

  test('an admin can preview only the exact face attached to this draft', async ({ assert }) => {
    useFakeDisk()
    const owner = await cloudFonts()
    const id = await owner.create()
    const admin = await cloudFonts({ email: 'admin@example.com' })
    await admin.user.assignRole(await Role.ensureAdmin())
    const path = urlFor('admin_zine_fonts.show', { zine_id: id, sha256: owner.digest })
    const font = await admin.request(path, 'GET')
    assert.equal(font.status, 200)
    assert.equal(font.headers.get('cache-control'), 'private, no-store')
    assert.equal(font.headers.get('x-content-type-options'), 'nosniff')
    assert.equal(font.headers.get('cross-origin-resource-policy'), 'same-origin')
    assert.isTrue(regular.equals(Buffer.from(await font.arrayBuffer())))
  })

  test('admin preview never grants access to the owner endpoint', async ({ assert }) => {
    useFakeDisk()
    const owner = await cloudFonts()
    const id = await owner.create()
    const admin = await cloudFonts({ email: 'admin@example.com' })
    await admin.user.assignRole(await Role.ensureAdmin())
    assert.equal(await status(admin.readFont(id)), 404)
  })

  test('admin preview cannot read a face belonging to a different draft', async ({ assert }) => {
    useFakeDisk()
    const owner = await cloudFonts()
    await owner.create()
    const { id } = await owner.createImageDraft()
    const admin = await cloudFonts({ email: 'admin@example.com' })
    await admin.user.assignRole(await Role.ensureAdmin())
    const path = urlFor('admin_zine_fonts.show', { zine_id: id, sha256: owner.digest })
    assert.equal(await status(admin.request(path, 'GET')), 404)
  })

  test('a different account cannot claim a pending upload with its session and digest', async ({
    assert,
  }) => {
    useFakeDisk()
    const owner = await cloudFonts()
    await owner.stage()
    const other = await cloudFonts({ email: 'other@example.com' })
    assert.equal(await status(other.saveFonts(undefined, 1, owner.session)), 422)
    assert.equal(await other.usage(), 0)
    assert.equal(await status(owner.saveFonts()), 200)
  })

  test('an upload from a switched account is refused', async ({ assert }) => {
    useFakeDisk()
    const owner = await cloudFonts()
    assert.equal(await status(owner.stage(regular, owner.user.id + 1)), 403)
  })

  test('a digest cannot enroll a document-only face in another project', async ({ assert }) => {
    useFakeDisk()
    const owner = await cloudFonts()
    await owner.create()
    assert.equal(await status(owner.saveFonts(undefined, 1, string.uuid())), 422)
  })

  test('the original library face survives deletion of a different version with the same style', async ({
    assert,
  }) => {
    useFakeDisk()
    const owner = await cloudFonts()
    const other = Buffer.concat([regular, Buffer.alloc(4)])
    assert.equal(await status(owner.add(other)), 200)
    const id = await owner.create()
    const draft = await owner.readFont(id)
    assert.isTrue(regular.equals(Buffer.from(await draft.arrayBuffer())))
    assert.equal(await owner.usage(), regular.length + other.length)
    await owner.destroy(id)
    assert.equal(await owner.usage(), other.length)
    const [library] = await owner.fonts()
    const stored = await owner.read(library.id)
    assert.isTrue(other.equals(Buffer.from(await stored.arrayBuffer())))
  })

  test('concurrent library and cloud retries succeed at the storage cap', async ({ assert }) => {
    const { results } = await concurrentFontRetries()
    assert.deepEqual(
      results.map((r) => r.status),
      [200, 200, 200]
    )
  })

  test('concurrent first-save retries create one draft', async ({ assert }) => {
    const { owner } = await concurrentFontRetries()
    const quota = await owner.quota()
    assert.equal(quota.usedZines.raw, 1)
  })

  test('concurrent retries charge the same bytes once across the library and cloud', async ({
    assert,
  }) => {
    const { owner } = await concurrentFontRetries()
    assert.equal(await owner.usage(), FREE_MAX_ASSET_BYTES_PER_USER)
  })

  test('only one font edit can commit at the same version', async ({ assert }) => {
    const { keep, drop } = await competingFontEdits()
    assert.sameMembers([keep.status, drop.status], [200, 409])
  })

  test('the winning edit determines whether the draft can serve the face', async ({ assert }) => {
    const { owner, id, keep } = await competingFontEdits()
    assert.equal(await status(owner.readFont(id)), keep.ok ? 200 : 404)
  })

  test('only the winning edit determines the font storage charge', async ({ assert }) => {
    const { owner, keep } = await competingFontEdits()
    assert.equal(await owner.usage(), keep.ok ? regular.length : 0)
  })

  test('a font edit one byte over the storage limit reports a quota error', async ({ assert }) => {
    const { rejected } = await rejectedFontEdit()
    assert.include(await rejected.json(), { code: 'E_ZINE_QUOTA_EXCEEDED' })
  })

  test('a storage rejection preserves the previous document and version', async ({ assert }) => {
    const { owner, id, before } = await rejectedFontEdit()
    assert.deepEqual(await owner.readDraftData(id), before)
  })

  test('a storage rejection leaves the staged face inaccessible through the draft', async ({
    assert,
  }) => {
    const { owner, id } = await rejectedFontEdit()
    assert.equal(await status(owner.readFont(id)), 404)
  })

  test('a rejected edit can reuse its upload after freeing space', async ({ assert }) => {
    const { owner, id, spare, projected } = await rejectedFontEdit()
    await owner.destroy(spare.id)
    assert.equal(await status(owner.saveFonts(id)), 200)
    assert.equal(await owner.usage(), projected - spare.bytes)
  })

  test('over-capacity edits may keep and release an existing face', async ({ assert }) => {
    useFakeDisk()
    const owner = await cloudFonts()
    const id = await owner.create()
    const limit = 50 * 1024 * 1024
    await seedAssetsSummingToBytes(owner.user, limit + 1)
    owner.document.metadata.title = 'Revised'
    assert.equal(await status(owner.saveFonts(id)), 200)
    assert.equal(await status(owner.save(undefined, id, 2)), 200)
    assert.equal(await owner.usage(), limit + 1)
  })

  test('private fonts cannot be published without web delivery permission', async ({ assert }) => {
    useFakeDisk()
    const owner = await cloudFonts()
    const id = await owner.create()
    assert.equal(await status(owner.publish(id)), 422)
  })

  test('adding a private face blocks updating an existing publication', async ({ assert }) => {
    const { update } = await republishWithPrivateFont()
    assert.equal(update.status, 422)
    assert.include(await update.json(), { code: 'E_INVALID_ZINE_PAYLOAD' })
  })

  test('a blocked update keeps the original public snapshot readable', async ({ assert }) => {
    const { original, path } = await republishWithPrivateFont()
    const current = await readAsGuest(path)
    assert.deepEqual(current.document, original.document)
  })

  const invalidFields = [
    { fields: ['file', 'file'] },
    { fields: ['file[]'] },
    { fields: ['file[0]'] },
    { fields: ['file', 'file[]'] },
    { fields: ['file', 'file[0]'] },
  ]

  test('rejects a font upload with multipart fields {fields}')
    .with(invalidFields)
    .run(async ({ assert }, { fields }) => {
      useFakeDisk()
      const owner = await cloudFonts()
      const upload = await owner.stage(regular, owner.user.id, owner.session, fields)
      assert.equal(upload.status, 422)
    })

  test('multipart fields {fields} leave no staged font on disk')
    .with(invalidFields)
    .run(async ({ assert }, { fields }) => {
      useFakeDisk()
      const owner = await cloudFonts()
      await owner.stage(regular, owner.user.id, owner.session, fields)
      const files = await drive.use().listAll('fonts', { recursive: true })
      assert.isEmpty([...files.objects])
    })

  test('rejects a font file that fails binary validation', async ({ assert }) => {
    useFakeDisk()
    const owner = await cloudFonts()
    assert.equal(await status(owner.stage(Buffer.from('not a font'))), 422)
  })

  const invalidReferences = [
    'wrong weight',
    'wrong size',
    'wrong family',
    'wrong style',
    'legacy schema',
    'wrong format',
    'unrelated face',
    'synthetic style',
    'missing notice',
    'invalid path',
    'missing file',
  ]

  test('rejects a font reference with {$self}')
    .with(invalidReferences)
    .run(async ({ assert }, fault) => {
      const { rejected } = await tryInvalidFontEdit(fault)
      assert.equal(rejected.status, 422)
    })

  test('an edit with {$self} leaves the confirmed draft unchanged')
    .with(invalidReferences)
    .run(async ({ assert }, fault) => {
      const { owner, id, before } = await tryInvalidFontEdit(fault)
      assert.deepEqual(await owner.readDraftData(id), before)
    })

  test('a direct library reference cannot omit the creator’s packaging notice', async ({
    assert,
  }) => {
    useFakeDisk()
    const owner = await cloudFonts()
    await owner.add(regular)
    owner.document.fonts[owner.digest].notices = []
    assert.equal(await status(owner.saveFonts()), 422)
  })

  test('rejects a damaged checksum adjustment before saving a bundled file', async ({ assert }) => {
    useFakeDisk()
    const owner = await cloudFonts()
    const bytes = Buffer.from(regular)
    const header = bytes.readUInt32BE(bytes.indexOf('head') + 8)
    bytes[header + 8] ^= 1
    assert.equal(await status(owner.stage(bytes)), 422)
  })

  test('a direct reference to a legacy file with a stale checksum is rejected', async ({
    assert,
  }) => {
    const { response } = await tryLegacyChecksumEdit()
    assert.equal(response.status, 422)
  })

  test('a non-portable library file cannot replace a working cloud fanzine', async ({ assert }) => {
    const { draft, id, before } = await tryLegacyChecksumEdit()
    assert.deepEqual(await draft.readDraftData(id), before)
  })

  test('an over-capacity edit can replace an exclusive face with a smaller image', async ({
    assert,
  }) => {
    useFakeDisk()
    const owner = await cloudFonts()
    const id = await owner.create()
    const limit = 50 * 1024 * 1024
    await seedAssetsSummingToBytes(owner.user, limit)
    const key = string.uuid()
    const image = await owner.uploadBytes(TINY_PNG_BYTES, 'photo.png', 'image/png', key, id, 1)
    assert.equal(image.status, 200)
    const { data } = (await image.json()) as { data: Data.ZineAsset }
    assert.equal(await status(owner.save(data.sha256, id, 1, key)), 200)
    assert.equal(await owner.usage(), limit + data.bytes.raw)
  })

  test('an image cannot use storage retained by a face in {$self}')
    .with(['My fonts', 'another draft'])
    .run(async ({ assert }, retainedBy) => {
      useFakeDisk()
      const owner = await cloudFonts()
      const id = await owner.create()
      if (retainedBy === 'My fonts') assert.equal(await status(owner.add(regular)), 200)
      else assert.equal(await status(owner.duplicate(id)), 302)
      await seedAssetsSummingToBytes(owner.user, FREE_MAX_ASSET_BYTES_PER_USER - regular.length)
      const image = await owner.uploadBytes(
        TINY_PNG_BYTES,
        'photo.png',
        'image/png',
        string.uuid(),
        id,
        1
      )
      assert.equal(image.status, 422)
      assert.include(await image.json(), { code: 'E_ZINE_QUOTA_EXCEEDED' })
    })

  test('releasing a rejected edit revokes unclaimed font uploads in that session', async ({
    assert,
  }) => {
    useFakeDisk()
    const owner = await cloudFonts()
    const { id } = await owner.createImageDraft()
    assert.equal(await status(owner.stage()), 204)
    assert.equal(await status(owner.releaseUpload(id, owner.session)), 204)
    assert.equal(await status(owner.saveFonts(id)), 422)
    assert.equal(await status(owner.stage()), 204)
    assert.equal(await status(owner.saveFonts(id)), 200)
  })

  test('releasing a draft edit leaves a second editor’s pending face available', async ({
    assert,
  }) => {
    useFakeDisk()
    const owner = await cloudFonts()
    const { id } = await owner.createImageDraft()
    const second = string.uuid()
    assert.equal(await status(owner.stage()), 204)
    assert.equal(await status(owner.stage(regular, owner.user.id, second)), 204)
    assert.equal(await status(owner.releaseUpload(id, owner.session)), 204)
    assert.equal(await status(owner.saveFonts(id, 1, second)), 200)
  })

  test('the draft URL cannot fetch a face retained only by My fonts', async ({ assert }) => {
    const { owner, id } = await removeLibraryFaceFromDraft()
    assert.equal(await status(owner.readFont(id)), 404)
  })

  test('removing a face from the draft leaves the library download intact', async ({ assert }) => {
    const { owner } = await removeLibraryFaceFromDraft()
    const [library] = await owner.fonts()
    const font = await owner.read(library.id)
    assert.isTrue(regular.equals(Buffer.from(await font.arrayBuffer())))
  })

  test('a face retained only by My fonts still counts toward storage', async ({ assert }) => {
    const { owner } = await removeLibraryFaceFromDraft()
    assert.equal(await owner.usage(), regular.length)
  })

  test('only the correct session can claim pending bytes within the same account', async ({
    assert,
  }) => {
    useFakeDisk()
    const owner = await cloudFonts()
    await owner.stage()
    const response = await owner.saveFonts(undefined, 1, string.uuid())
    assert.equal(response.status, 422)
    assert.include(await response.json(), { reason: 'missingFont' })
    assert.equal(await status(owner.saveFonts()), 200)
  })

  test('returning a legacy draft to built-in fonts releases its last file', async ({ assert }) => {
    useFakeDisk()
    const owner = await cloudFonts()
    const { id } = await owner.createImageDraft()
    await owner.stage()
    assert.equal(await status(owner.saveFonts(id)), 200)
    assert.equal(await status(owner.readFont(id)), 200)
    assert.equal(await status(owner.save(undefined, id, 2)), 200)
    const files = await drive.use().listAll('fonts', { recursive: true })
    assert.isEmpty([...files.objects])
  })

  test('concurrent font uploads and a library collision leave one stored file', async ({
    assert,
  }) => {
    useFakeDisk()
    const owner = await cloudFonts()
    const uploads = await Promise.all([owner.stage(), owner.stage()])
    assert.deepEqual(
      uploads.map((r) => r.status),
      [204, 204]
    )
    assert.equal(await status(owner.add(regular)), 200)
    assert.equal(await status(owner.saveFonts()), 200)
    const files = await drive.use().listAll('fonts', { recursive: true })
    assert.lengthOf([...files.objects], 1)
  })

  test('an abandoned first save can release space for another project without a draft ID', async ({
    assert,
  }) => {
    const owner = await fullFontStaging()
    const next = string.uuid()
    assert.equal(await status(owner.stage(regular, owner.user.id, next)), 422)
    assert.equal(await status(owner.releaseFonts()), 204)
    assert.equal(await status(owner.stage(regular, owner.user.id, next)), 204)
  })

  test('a different account cannot release a pending first save using its session key', async ({
    assert,
  }) => {
    useFakeDisk()
    const owner = await cloudFonts()
    const other = await cloudFonts({ email: 'other@example.com' })
    assert.equal(await status(owner.stage()), 204)
    assert.equal(await status(other.releaseFonts(owner.session)), 204)
    assert.equal(await status(owner.saveFonts()), 200)
  })

  test('a switched account cannot release a first save', async ({ assert }) => {
    useFakeDisk()
    const owner = await cloudFonts()
    assert.equal(await status(owner.releaseFonts(owner.session, owner.user.id + 1)), 403)
  })

  test('releasing one first save preserves another tab’s upload of the same bytes', async ({
    assert,
  }) => {
    useFakeDisk()
    const owner = await cloudFonts()
    const second = string.uuid()
    assert.equal(await status(owner.stage()), 204)
    assert.equal(await status(owner.stage(regular, owner.user.id, second)), 204)
    assert.equal(await status(owner.releaseFonts()), 204)
    assert.equal(await status(owner.saveFonts(undefined, 1, second)), 200)
  })

  test('late first-save cleanup never removes a committed face', async ({ assert }) => {
    useFakeDisk()
    const owner = await cloudFonts()
    const id = await owner.create()
    assert.equal(await status(owner.releaseFonts()), 204)
    assert.equal(await status(owner.readFont(id)), 200)
  })

  test('late first-save cleanup leaves the next edit in the same tab intact', async ({
    assert,
  }) => {
    const { owner, id } = await stageDraftReplacement()
    assert.equal(await status(owner.releaseFonts()), 204)
    assert.equal(await status(owner.saveFonts(id)), 200)
  })

  test('the pending allowance rejects another distinct upload', async ({ assert }) => {
    const owner = await fullFontStaging()
    const overflow = Buffer.concat([regular, Buffer.alloc(4)])
    assert.equal(await status(owner.stage(overflow)), 422)
  })

  test('a retry can claim a file at the pending limit', async ({ assert }) => {
    const owner = await fullFontStaging()
    assert.equal(await status(owner.stage()), 204)
    assert.equal(await status(owner.saveFonts()), 200)
    assert.equal(await owner.usage(), regular.length)
  })

  test('a first save discards unused staged files', async ({ assert }) => {
    const owner = await fullFontStaging()
    assert.equal(await status(owner.saveFonts()), 200)
    const files = await drive.use().listAll('fonts', { recursive: true })
    assert.lengthOf([...files.objects], 1)
  })

  test('a rejected first save leaves no staged file blocking the next project', async ({
    assert,
  }) => {
    useFakeDisk()
    const owner = await cloudFonts()
    await seedAssetsSummingToBytes(owner.user, 50 * 1024 * 1024)
    assert.equal(await status(owner.stage()), 204)
    assert.equal(await status(owner.saveFonts()), 422)
    const files = await drive.use().listAll('fonts', { recursive: true })
    assert.isEmpty([...files.objects])
  })

  test('a former Pro owner can save a second copy of more than 50 MB of existing faces', async ({
    assert,
  }) => {
    useFakeDisk()
    const owner = await cloudFonts()
    await grantProAnnual(owner.user)
    const page = owner.document.pages[0]
    const first = page.elements[0]
    const record = owner.document.fonts[owner.digest]
    page.elements = []
    owner.document.fonts = {}
    const faces = []
    for (let i = 0; i < 4; i++) {
      const file = Buffer.alloc(13 * 1024 * 1024 + i * 4)
      regular.copy(file)
      const hash = await sha256Hex(new Uint8Array(file))
      faces.push(file)
      owner.document.fonts[hash] = { ...record, bytes: file.length, path: 'fonts/' + hash + '.ttf' }
      if (first.type === 'text')
        page.elements.push({ ...first, id: 't' + i, fontFamily: 'fz-' + hash })
      assert.equal(await status(owner.stage(file)), 204)
    }
    assert.equal(await status(owner.saveFonts()), 200)
    const before = await owner.usage()
    timeTravel('31d')
    const key = string.uuid()
    for (const face of faces) assert.equal(await status(owner.stage(face, owner.user.id, key)), 204)
    assert.equal(await status(owner.saveFonts(undefined, 1, key)), 200)
    assert.equal(await owner.usage(), before)
  }).timeout(60000)

  test('a second draft owned by the same creator cannot serve an unrelated face', async ({
    assert,
  }) => {
    useFakeDisk()
    const owner = await cloudFonts()
    const source = await owner.create()
    const { id } = await owner.createImageDraft()
    assert.equal(await status(owner.readFont(source)), 200)
    assert.equal(await status(owner.readFont(id)), 404)
  })
})

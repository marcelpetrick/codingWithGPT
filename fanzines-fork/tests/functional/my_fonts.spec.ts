import string from '@adonisjs/core/helpers/string'
import { urlFor } from '@adonisjs/core/services/url_builder'
import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import limiter from '@adonisjs/limiter/services/main'
import { useFakeDisk } from '#tests/helpers/drive'
import {
  seedAssetsSummingToBytes,
  grantProAnnual,
  grantProLifetime,
} from '#tests/helpers/entitlement_fixtures'
import { status } from '#tests/helpers/image_quota'
import { sizedPng } from '#tests/helpers/zine_fixtures'
import type { Data } from '../../.adonisjs/client/data.js'
import {
  black,
  withFontTable,
  fontCollection,
  woff,
  fontLibrary,
  migrateExistingFontLibraries,
  interruptFontUpload,
  pruneDuringFontUpload,
  raceFontVersions,
  retryFontAtCapacity,
  uploadConflictingStyle,
  namedFont,
  regular,
  bold,
  italic,
  otherFamily,
} from '#tests/helpers/my_fonts'

const free = 50 * 1024 * 1024

test.group('Private font library', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(() => () => limiter.clear(['memory']))

  test('concurrent retries return one created font and one duplicate', async ({ assert }) => {
    const { results } = await retryFontAtCapacity()
    assert.sameMembers(
      await Promise.all(
        results.map(async (r) => ((await r.json()) as { data: { result: string } }).data.result)
      ),
      ['created', 'duplicate']
    )
  })

  test('concurrent retries charge the file once at 50 MB', async ({ assert }) => {
    const { owner } = await retryFontAtCapacity()
    assert.equal(await owner.usage(), free)
  })

  test('concurrent styles are both available through one family entry', async ({ assert }) => {
    useFakeDisk()
    const owner = await fontLibrary()
    const results = await Promise.all([owner.add(regular), owner.add(bold)])
    assert.deepEqual(
      results.map((result) => result.status),
      [200, 200]
    )
    const families = await owner.fonts({ families: true })
    assert.lengthOf(families, 1)
    const styles = await owner.fonts({ familyOf: families[0].id })
    assert.sameMembers(
      styles.map((font) => font.style),
      ['Regular', 'Bold']
    )
  })

  test('concurrent font uploads leave the fanzine count unchanged', async ({ assert }) => {
    const { owner } = await retryFontAtCapacity()
    const quota = await owner.quota()
    assert.equal(quota.usedZines.raw, 0)
  })

  test('a font that fills storage leaves no space for an image', async ({ assert }) => {
    useFakeDisk()
    const owner = await fontLibrary()
    await seedAssetsSummingToBytes(owner.user, free - regular.length)
    assert.equal(await status(owner.add(regular)), 200)
    const image = await owner.upload()
    assert.equal(image.status, 422)
    assert.include(await image.json(), { code: 'E_ZINE_QUOTA_EXCEEDED' })
  })

  test('duplicating an image would exceed the shared quota by one byte with a library font', async ({
    assert,
  }) => {
    useFakeDisk()
    const owner = await fontLibrary()
    const { id, bytes } = await owner.createImageDraft()
    await seedAssetsSummingToBytes(owner.user, free - 2 * bytes - regular.length + 1)
    assert.equal(await status(owner.add(regular)), 200)

    const copy = await owner.duplicate(id)
    assert.equal(copy.status, 422)
    assert.include(await copy.json(), { code: 'E_ZINE_QUOTA_EXCEEDED' })
    const quota = await owner.quota()
    assert.equal(quota.usedZines.raw, 1)
    assert.equal(quota.usedBytes.raw, free - bytes + 1)
  })

  test('saving a replacement counts library fonts when publication retains the original', async ({
    assert,
  }) => {
    useFakeDisk()
    const owner = await fontLibrary()
    const { id, bytes } = await owner.createImageDraft(sizedPng(2))
    const incoming = sizedPng(1)
    // Both images fit without the font. Keeping all three exceeds the limit by one byte.
    await seedAssetsSummingToBytes(owner.user, free - bytes - regular.length - incoming.length + 1)
    assert.equal(await status(owner.add(regular)), 200)

    const editor = string.uuid()
    const staged = await owner.uploadBytes(incoming, 'photo.png', 'image/png', editor, id, 1)
    assert.equal(staged.status, 200)
    const { data: next } = (await staged.json()) as { data: Data.ZineAsset }
    assert.equal(await status(owner.publish(id)), 200)

    const saved = await owner.save(next.sha256, id, 1, editor)
    assert.equal(saved.status, 422)
    assert.include(await saved.json(), { code: 'E_ZINE_QUOTA_EXCEEDED' })
  })

  test('the private library list cannot be cached', async ({ assert }) => {
    const owner = await fontLibrary()
    const response = await owner.list()
    assert.include(response.headers.get('cache-control')!, 'no-store')
  })

  test('the library exposes only face metadata for preview and style matching', async ({
    assert,
  }) => {
    useFakeDisk()
    const owner = await fontLibrary()
    await owner.add(regular)
    const [font] = await owner.fonts()
    assert.deepEqual(Object.keys(font).sort(), ['family', 'id', 'sha256', 'style', 'weight'])
  })

  test('the migration keeps each owner’s newest face per family across batches', async ({
    assert,
  }) => {
    const { first, second } = await migrateExistingFontLibraries()
    const firstFamilies = await first.fonts({ families: true })
    const secondFamilies = await second.fonts({ families: true })
    assert.deepEqual(
      firstFamilies.map((font) => `${font.family} ${font.style}`),
      ['Mono Bold', 'Serif Regular']
    )
    assert.deepEqual(
      secondFamilies.map((font) => `${font.family} ${font.style}`),
      ['Mono Italic']
    )
  })

  test('the picker lists one representative per family in normalized name order', async ({
    assert,
  }) => {
    useFakeDisk()
    const owner = await fontLibrary()
    await grantProLifetime(owner.user)
    await owner.add(otherFamily)
    await owner.add(regular)
    await owner.add(namedFont('SOURCE Code Pro', 'Light'))
    const families = await owner.fonts({ families: true })
    assert.deepEqual(
      families.map((font) => font.family),
      ['Bangers', 'SOURCE Code Pro']
    )
  })

  test('each family directory contains only its owner’s fonts', async ({ assert }) => {
    useFakeDisk()
    const first = await fontLibrary()
    const second = await fontLibrary({ email: 'second@example.com' })
    await first.add(regular)
    await second.add(otherFamily)
    const firstFamilies = await first.fonts({ families: true })
    const secondFamilies = await second.fonts({ families: true })
    assert.deepEqual(
      [firstFamilies, secondFamilies].map((fonts) => fonts.map((font) => font.family)),
      [['Source Code Pro'], ['Bangers']]
    )
  })

  test('adding a style preserves another owner’s entry for the same family', async ({ assert }) => {
    useFakeDisk()
    const first = await fontLibrary()
    const second = await fontLibrary({ email: 'second@example.com' })
    await first.add(regular)
    await second.add(bold)
    await first.add(italic)
    const families = await second.fonts({ families: true })
    assert.deepEqual(
      families.map((font) => font.style),
      ['Bold']
    )
  })

  test('a family lookup lists only the supplied styles of the chosen family', async ({
    assert,
  }) => {
    useFakeDisk()
    const owner = await fontLibrary()
    await grantProLifetime(owner.user)
    await owner.add(regular)
    const [reference] = await owner.fonts()
    await owner.add(otherFamily)
    await owner.add(namedFont('SOURCE Code Pro', 'Light'))
    const styles = await owner.fonts({ familyOf: reference.id })
    assert.sameMembers(
      styles.map((font) => font.style),
      ['Regular', 'Light']
    )
  })

  test('a foreign face cannot identify a family even when both owners have it', async ({
    assert,
  }) => {
    useFakeDisk()
    const owner = await fontLibrary()
    const other = await fontLibrary({ email: 'other@example.com' })
    await owner.add(regular)
    await other.add(bold)
    const [foreign] = await other.fonts()
    assert.deepEqual(await owner.fonts({ familyOf: foreign.id }), [])
  })

  test('the picker receives the {weight} weight of the actual face')
    .with([
      { bytes: regular, weight: 400 },
      { bytes: bold, weight: 700 },
      { bytes: black, weight: 900 },
    ])
    .run(async ({ assert }, { bytes, weight }) => {
      useFakeDisk()
      const owner = await fontLibrary()
      await owner.add(bytes)
      const [font] = await owner.fonts()
      assert.equal(font.weight, weight)
    })

  test('an upload without notices gives its owner an empty notice list', async ({ assert }) => {
    useFakeDisk()
    const owner = await fontLibrary()
    await owner.add(regular, { notices: '' })
    const [font] = await owner.fonts()
    const response = await owner.request(urlFor('font_notices.show', { id: font.id }), 'GET')
    assert.deepEqual(await response.json(), { data: { notices: [] } })
  })

  test('{style} returns its own notices in a library with multiple faces')
    .with([{ style: 'Regular' }, { style: 'Bold' }])
    .run(async ({ assert }, { style }) => {
      useFakeDisk()
      const owner = await fontLibrary()
      await owner.add(regular, { notices: 'Regular license' })
      await owner.add(bold, { notices: 'Bold license' })
      const fonts = await owner.fonts()
      const { id } = fonts.find((font) => font.style === style)!
      const response = await owner.request(urlFor('font_notices.show', { id }), 'GET')
      assert.deepEqual(await response.json(), { data: { notices: [style + ' license'] } })
    })

  test('a font’s packaging notices are private and cannot be cached', async ({ assert }) => {
    useFakeDisk()
    const owner = await fontLibrary()
    await owner.add(regular)
    const [font] = await owner.fonts()
    const response = await owner.request(urlFor('font_notices.show', { id: font.id }), 'GET')
    assert.equal(response.headers.get('cache-control'), 'private, no-store')
  })

  test('a second creator cannot list another creator’s fonts', async ({ assert }) => {
    useFakeDisk()
    const owner = await fontLibrary()
    const other = await fontLibrary({ email: 'second@example.com' })
    assert.equal(await status(owner.add(regular)), 200)
    assert.deepEqual(await other.fonts(), [])
  })

  test('a different account cannot read a library font’s notices', async ({ assert }) => {
    useFakeDisk()
    const owner = await fontLibrary()
    await owner.add(regular)
    const [font] = await owner.fonts()
    const other = await fontLibrary({ email: 'other@example.com' })
    const response = await other.request(urlFor('font_notices.show', { id: font.id }), 'GET')
    assert.equal(response.status, 404)
  })

  test('another creator cannot preview a private font {when}')
    .with([
      { when: 'before uploading their own copy', ownsCopy: false },
      { when: 'after uploading identical bytes', ownsCopy: true },
    ])
    .run(async ({ assert }, { ownsCopy }) => {
      useFakeDisk()
      const owner = await fontLibrary()
      const other = await fontLibrary({ email: 'second@example.com' })
      await owner.add(regular)
      const [font] = await owner.fonts()
      if (ownsCopy) assert.equal(await status(other.add(regular)), 200)
      assert.equal(await status(other.read(font.id)), 404)
    })

  test('identical font bytes count toward each uploader’s own quota', async ({ assert }) => {
    useFakeDisk()
    const owner = await fontLibrary()
    const other = await fontLibrary({ email: 'second@example.com' })
    assert.equal(await status(owner.add(regular)), 200)
    assert.equal(await status(other.add(regular)), 200)
    assert.equal(await owner.usage(), regular.length)
    assert.equal(await other.usage(), regular.length)
  })

  test('a guest cannot upload a valid font to a named account', async ({ assert }) => {
    useFakeDisk()
    const owner = await fontLibrary()
    const origin = `http://${process.env.HOST}:${process.env.PORT}`
    // Pass CSRF validation with the guest's own cookies so the request reaches authentication.
    const guest = await fetch(origin + urlFor('editor'))
    const cookies = guest.headers.getSetCookie().map((cookie) => cookie.split(';')[0])
    const token = cookies.find((cookie) => cookie.startsWith('XSRF-TOKEN='))
    const body = new FormData()
    body.set('expectedUserId', String(owner.user.id))
    body.set('packaging', 'yes')
    body.set('file', new Blob([new Uint8Array(regular)]), 'regular.ttf')
    const response = await fetch(origin + urlFor.post('my_fonts.store').url, {
      method: 'POST',
      headers: {
        'Accept': 'application/json',
        'Cookie': cookies.join('; '),
        'X-XSRF-TOKEN': decodeURIComponent(token!.slice('XSRF-TOKEN='.length)),
      },
      body,
      redirect: 'manual',
    })
    assert.equal(response.status, 401)
    assert.deepEqual(await owner.fonts(), [])
    assert.equal(await owner.usage(), 0)
  })

  test('guest cannot read {resource}')
    .with([{ resource: 'library' }, { resource: 'preview' }, { resource: 'notices' }])
    .run(async ({ assert }, { resource }) => {
      useFakeDisk()
      const owner = await fontLibrary()
      await owner.add(regular)
      const [font] = await owner.fonts()
      const path =
        resource === 'library'
          ? urlFor('my_fonts.index', {}, { qs: { expectedUserId: owner.user.id } })
          : resource === 'preview'
            ? urlFor('my_fonts.show', { id: font.id })
            : urlFor('font_notices.show', { id: font.id })
      const guest = await fetch(`http://${process.env.HOST}:${process.env.PORT}` + path, {
        headers: { Accept: 'application/json' },
        redirect: 'manual',
      })
      assert.equal(guest.status, 401)
    })

  test('streams private {type} bytes only to their owner')
    .with([
      { type: 'font/ttf', bytes: regular },
      { type: 'font/otf', bytes: italic },
    ])
    .run(async ({ assert }, { type, bytes }) => {
      useFakeDisk()
      const owner = await fontLibrary()
      assert.equal(await status(owner.add(bytes)), 200)
      const [font] = await owner.fonts()
      const preview = await owner.read(font.id)
      assert.include(preview.headers.get('cache-control')!, 'no-store')
      assert.equal(preview.headers.get('content-type'), type)
      assert.equal(preview.headers.get('x-content-type-options'), 'nosniff')
      assert.equal(preview.headers.get('cross-origin-resource-policy'), 'same-origin')
      assert.deepEqual(Buffer.from(await preview.arrayBuffer()), bytes)
    })

  test('another creator must confirm packaging independently', async ({ assert }) => {
    useFakeDisk()
    const owner = await fontLibrary()
    const other = await fontLibrary({ email: 'other@example.com' })
    await owner.add(regular)
    assert.equal(await status(other.add(regular, { confirmed: false })), 422)
    assert.deepEqual(await other.fonts(), [])
  })

  test('upload {outcome} notices')
    .with([
      { outcome: 'accepts omitted', notices: '', expected: 200 },
      { outcome: 'rejects oversized', notices: 'x'.repeat(64001), expected: 422 },
    ])
    .run(async ({ assert }, { notices, expected }) => {
      useFakeDisk()
      const owner = await fontLibrary()
      assert.equal(await status(owner.add(regular, { notices })), expected)
    })

  const pruningModes = [
    { mode: 'dry run', dryRun: true },
    { mode: 'cleanup', dryRun: false },
  ]

  test('upload response after a {mode} during an expired font write')
    .with(pruningModes)
    .run(async (ctx, { dryRun }) => {
      const { result } = await pruneDuringFontUpload(ctx, dryRun)
      ctx.assert.equal(result.status, dryRun ? 200 : 500)
    })

  test('library membership after a {mode} during an expired font write')
    .with(pruningModes)
    .run(async (ctx, { dryRun }) => {
      const { owner } = await pruneDuringFontUpload(ctx, dryRun)
      ctx.assert.lengthOf(await owner.fonts(), dryRun ? 1 : 0)
    })

  test('stored file after a {mode} during an expired font write')
    .with(pruningModes)
    .run(async (ctx, { dryRun }) => {
      const { fake, key } = await pruneDuringFontUpload(ctx, dryRun)
      if (dryRun) fake.assertExists(key)
      else fake.assertMissing(key)
    })

  test('charged bytes after a {mode} during an expired font write')
    .with(pruningModes)
    .run(async (ctx, { dryRun }) => {
      const { owner } = await pruneDuringFontUpload(ctx, dryRun)
      ctx.assert.equal(await owner.usage(), dryRun ? regular.length : 0)
    })

  test('an interrupted Drive write reports an upload failure', async ({ assert }) => {
    const { response } = await interruptFontUpload()
    assert.equal(response.status, 500)
  })

  test('an interrupted Drive write leaves no charge even when deletion fails', async ({
    assert,
  }) => {
    const { owner } = await interruptFontUpload()
    assert.equal(await owner.usage(), 0)
  })

  test('an editor left open across an account switch cannot send a font to the new account', async ({
    assert,
  }) => {
    useFakeDisk()
    const first = await fontLibrary()
    const other = await fontLibrary({ email: 'new@example.com' })
    assert.equal(await status(other.add(regular, { account: first.user.id })), 403)
    assert.deepEqual(await other.fonts(), [])
  })

  test('an editor left open across an account switch cannot list the new library', async ({
    assert,
  }) => {
    const first = await fontLibrary()
    const other = await fontLibrary({ email: 'new@example.com' })
    const response = await other.request(
      urlFor('my_fonts.index', {}, { qs: { expectedUserId: first.user.id } }),
      'GET'
    )
    assert.equal(response.status, 403)
  })

  test('Free can add Regular, Bold, Italic and Black in one family', async ({ assert }) => {
    useFakeDisk()
    const owner = await fontLibrary()
    for (const face of [regular, bold, italic, black])
      assert.equal(await status(owner.add(face)), 200)
    const fonts = await owner.fonts()
    assert.sameMembers(
      fonts.map((font) => font.style),
      ['Regular', 'Bold', 'Italic', 'Black']
    )
  })

  test('adding four styles twice charges only their distinct bytes', async ({ assert }) => {
    useFakeDisk()
    const owner = await fontLibrary()
    const files = [regular, bold, italic, black]
    for (const file of [...files, ...files]) await owner.add(file)
    assert.equal(await owner.usage(), regular.length + bold.length + italic.length + black.length)
  })

  test('only one concurrent version of a style succeeds', async ({ assert }) => {
    const { responses } = await raceFontVersions()
    assert.sameMembers(
      responses.map((response) => response.status),
      [200, 409]
    )
    assert.deepEqual(await responses.find((response) => response.status === 409)!.json(), {
      data: { result: 'conflict' },
    })
  })

  test('concurrent versions leave only the winning bytes available for preview', async ({
    assert,
  }) => {
    const { owner, versions, responses } = await raceFontVersions()
    const fonts = await owner.fonts()
    assert.lengthOf(fonts, 1)
    const preview = await owner.read(fonts[0].id)
    const winner = versions[responses.findIndex((response) => response.ok)]
    assert.deepEqual(Buffer.from(await preview.arrayBuffer()), winner)
  })

  test('only one family wins concurrent Free additions', async ({ assert }) => {
    useFakeDisk()
    const owner = await fontLibrary()
    const results = await Promise.all([owner.add(regular), owner.add(otherFamily)])
    assert.sameMembers(
      results.map((r) => r.status),
      [200, 409]
    )
    assert.deepEqual(await results.find((r) => r.status === 409)!.json(), {
      data: { result: 'family' },
    })
    assert.lengthOf(await owner.fonts(), 1)
  })

  const equivalentNames = [
    { difference: 'case', family: 'NEW TYPE', style: 'a bold' },
    { difference: 'Unicode compatibility forms', family: 'Ｎew Type', style: 'Ａ Bold' },
    { difference: 'repeated spaces', family: 'New   Type', style: 'A  Bold' },
  ]

  test('Free recognizes the same family despite {difference}')
    .with(equivalentNames)
    .run(async ({ assert }, { family }) => {
      useFakeDisk()
      const owner = await fontLibrary()
      assert.equal(await status(owner.add(namedFont('New Type', 'A Bold'))), 200)
      assert.equal(await status(owner.add(namedFont(family, 'Light'))), 200)
      const fonts = await owner.fonts()
      assert.sameMembers(
        fonts.map((font) => font.style),
        ['A Bold', 'Light']
      )
    })

  test('an occupied style conflicts despite {difference}')
    .with(equivalentNames)
    .run(async ({ assert }, { style }) => {
      useFakeDisk()
      const owner = await fontLibrary()
      assert.equal(await status(owner.add(namedFont('New Type', 'A Bold'))), 200)
      const collision = await owner.add(namedFont('New Type', style))
      assert.equal(collision.status, 409)
      assert.deepEqual(await collision.json(), { data: { result: 'conflict' } })
    })

  test('a different file for an occupied style returns a conflict', async ({ assert }) => {
    const { conflict } = await uploadConflictingStyle()
    assert.equal(conflict.status, 409)
    assert.deepEqual(await conflict.json(), { data: { result: 'conflict' } })
  })

  test('a style conflict preserves the original font bytes', async ({ assert }) => {
    const { owner } = await uploadConflictingStyle()
    const [font] = await owner.fonts()
    const preview = await owner.read(font.id)
    assert.deepEqual(Buffer.from(await preview.arrayBuffer()), regular)
  })

  test('a style conflict leaves storage usage unchanged', async ({ assert }) => {
    const { owner } = await uploadConflictingStyle()
    assert.equal(await owner.usage(), regular.length)
  })

  test('two styles cannot spend the same remaining bytes', async ({ assert }) => {
    useFakeDisk()
    const owner = await fontLibrary()
    await seedAssetsSummingToBytes(owner.user, free - regular.length)
    const results = await Promise.all([owner.add(regular), owner.add(bold)])
    assert.sameMembers(
      results.map((r) => r.status),
      [200, 409]
    )
    assert.deepEqual(await results.find((r) => r.status === 409)!.json(), {
      data: { result: 'storage' },
    })
    assert.lengthOf(await owner.fonts(), 1)
    assert.isAtMost(await owner.usage(), free)
  })

  test('image and font uploads compete for the same final bytes', async ({ assert }) => {
    useFakeDisk()
    const owner = await fontLibrary()
    await seedAssetsSummingToBytes(owner.user, free - regular.length)
    const results = await Promise.all([owner.add(regular), owner.upload()])
    assert.lengthOf(
      results.filter((r) => r.ok),
      1
    )
    assert.include([409, 422], results.find((r) => !r.ok)!.status)
    assert.isAtMost(await owner.usage(), free)
  })

  const proPlans = [
    { kind: 'annual', grant: grantProAnnual },
    { kind: 'lifetime', grant: grantProLifetime },
  ]

  test('Pro {kind} allows multiple families')
    .with(proPlans)
    .run(async ({ assert }, { grant }) => {
      useFakeDisk()
      const owner = await fontLibrary()
      await grant(owner.user)
      assert.equal(await status(owner.add(regular)), 200)
      assert.equal(await status(owner.add(otherFamily)), 200)
    })

  test('Pro {kind} allows uploads up to exactly 1 GB')
    .with(proPlans)
    .run(async ({ assert }, { grant }) => {
      useFakeDisk()
      const owner = await fontLibrary()
      await grant(owner.user)
      await seedAssetsSummingToBytes(owner.user, 1024 ** 3 - regular.length)
      assert.equal(await status(owner.add(regular)), 200)
      const overflow = await owner.add(bold)
      assert.equal(overflow.status, 409)
      assert.deepEqual(await overflow.json(), { data: { result: 'storage' } })
      assert.equal(await owner.usage(), 1024 ** 3)
    })

  test('upload {outcome} the 15 MiB limit')
    .with([
      { outcome: 'accepts a file at', extra: 0, expected: 200 },
      { outcome: 'rejects a file one byte above', extra: 1, expected: 422 },
    ])
    .run(async ({ assert }, { extra, expected }) => {
      useFakeDisk()
      const owner = await fontLibrary()
      const bytes = Buffer.alloc(15 * 1024 * 1024 + extra)
      regular.copy(bytes)
      assert.equal(await status(owner.add(bytes)), expected)
      assert.equal(await owner.usage(), expected === 200 ? bytes.length : 0)
    })

  test('accepts a font with {extra} trailing zero bytes')
    .with([{ extra: 1 }, { extra: 2 }, { extra: 3 }])
    .run(async ({ assert }, { extra }) => {
      useFakeDisk()
      const owner = await fontLibrary()
      const file = Buffer.concat([regular, Buffer.alloc(extra)])
      assert.equal(await status(owner.add(file)), 200)
    })

  // The head table's own checksum excludes checkSumAdjustment.
  const badChecksum = Buffer.from(regular)
  badChecksum[regular.readUInt32BE(regular.indexOf('head') + 8) + 8] ^= 1
  const invalidUploads: { kind: string; bytes: Buffer; extraField?: string }[] = [
    { kind: 'an incorrect whole-file checksum', bytes: badChecksum },
    { kind: 'a damaged partial final word', bytes: Buffer.concat([regular, Buffer.from([1])]) },
    ...['file', 'file[]', 'file[0]', 'other'].map((extraField) => ({
      kind: `a second font submitted as ${extraField}`,
      bytes: regular,
      extraField,
    })),
    {
      kind: 'a variation table',
      bytes: Buffer.from(regular).fill(
        'fvar',
        regular.indexOf('DSIG'),
        regular.indexOf('DSIG') + 4
      ),
    },
    {
      kind: 'missing name metadata',
      bytes: Buffer.from(regular).fill(
        'NONE',
        regular.indexOf('name'),
        regular.indexOf('name') + 4
      ),
    },
    { kind: 'an invalid post table', bytes: withFontTable('post', (table) => table.fill(0)) },
    { kind: 'missing glyph mappings', bytes: withFontTable('cmap', (table) => table.fill(0)) },
    {
      kind: 'invalid metrics',
      bytes: withFontTable('hhea', (table) => table.writeUInt16BE(0, 34)),
    },
    {
      kind: 'invalid glyph offsets',
      bytes: withFontTable('loca', (table) => table.fill(255, 0, 4)),
    },
    { kind: 'truncation', bytes: regular.subarray(0, 2000) },
    { kind: 'WOFF', bytes: woff },
    { kind: 'collection', bytes: fontCollection() },
    { kind: 'corrupt tables', bytes: Buffer.from(regular).fill(0, 1400, 1450) },
  ]

  test('rejects {kind}')
    .with(invalidUploads)
    .run(async ({ assert }, { bytes, extraField }) => {
      useFakeDisk()
      const owner = await fontLibrary()
      assert.equal(await status(owner.add(bytes, { extraField })), 422)
    })

  test('{kind} creates no library entry')
    .with(invalidUploads)
    .run(async ({ assert }, { bytes, extraField }) => {
      useFakeDisk()
      const owner = await fontLibrary()
      await owner.add(bytes, { extraField })
      assert.deepEqual(await owner.fonts(), [])
    })

  test('{kind} uses no storage')
    .with(invalidUploads)
    .run(async ({ assert }, { bytes, extraField }) => {
      useFakeDisk()
      const owner = await fontLibrary()
      await owner.add(bytes, { extraField })
      assert.equal(await owner.usage(), 0)
    })
})

import { randomUUID } from 'node:crypto'
import string from '@adonisjs/core/helpers/string'
import { urlFor } from '@adonisjs/core/services/url_builder'
import { createSampleZineDocument, TINY_PNG_BYTES } from '#tests/helpers/zine_fixtures'
import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import limiter from '@adonisjs/limiter/services/main'
import { useFakeDisk } from '#tests/helpers/drive'
import { useFakeGoogleOAuth } from '#tests/helpers/fake_google_oauth'
import { extractSessionCookies } from '#tests/helpers/posthog_support'
import {
  extractInertiaPageFromHtml,
  formerFanzineLimits,
  seedDraftZinesForUser,
} from '#tests/helpers/entitlement_fixtures'
import { useFakePostHog } from '#tests/helpers/fake_posthog'
import { library, status } from '#tests/helpers/image_quota'
import type { Data } from '../../.adonisjs/client/data.js'

test.group('Zine handoff idempotency', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(() => () => limiter.clear(['memory']))

  test('delivers the matching Google return only once ({attempt})')
    .with([{ attempt: 'normal' }, { attempt: 'unrelated' }])
    .run(async ({ assert }, { attempt }) => {
      const origin = `http://${process.env.HOST}:${process.env.PORT}`
      const editor = urlFor('localized.editor', { locale: 'en' })
      const { cookieHeader, xsrfToken } = extractSessionCookies(await fetch(origin + editor))
      const handoffKey = string.uuid()
      const redirect = await fetch(
        origin + urlFor.post('social_auth.redirect', { provider: 'google' }).url,
        {
          method: 'POST',
          redirect: 'manual',
          headers: {
            'Cookie': cookieHeader,
            'X-XSRF-TOKEN': xsrfToken,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ next: 'editor', locale: 'en', handoffKey }),
        }
      )
      const google = new URL(redirect.headers.get('location')!)
      assert.notInclude(google.href, handoffKey)
      const state = google.searchParams.get('state')
      assert.isOk(state)
      // Ally accepts this Google response. The editor must also match its own round-trip.
      useFakeGoogleOAuth()
      const callback = (returned: string) =>
        fetch(
          origin +
            urlFor(
              'social_auth.callback',
              { provider: 'google' },
              { qs: { state: returned, code: 'google-test-code' } }
            ),
          { redirect: 'manual', headers: { Cookie: extractSessionCookies(redirect).cookieHeader } }
        )
      if (attempt === 'unrelated') {
        const rejected = await callback(string.uuid())
        assert.equal(
          rejected.headers.get('location'),
          urlFor('localized.sessions.create', { locale: 'en' })
        )
      }
      const result = await callback(state!)
      const location = result.headers.get('location')!
      const target = new URL(location, origin)
      assert.equal(target.pathname, editor)
      assert.deepEqual([...target.searchParams.keys()], ['signIn'])
      assert.notInclude(location, handoffKey)
      const headers = { Cookie: extractSessionCookies(result).cookieHeader }
      // A background request from another tab must not take the editor's sign-in result.
      const home = await fetch(origin + urlFor('home'), { headers })
      assert.notInclude(await home.text(), handoffKey)
      const page = await fetch(origin + location, { headers })
      const { flash, props } = extractInertiaPageFromHtml<{ user?: { id: number } }>(
        await page.text()
      )
      assert.isNumber(props.user?.id)
      assert.deepInclude(flash, {
        editorSignIn: { key: handoffKey, userId: props.user!.id },
      })
      const again = await fetch(origin + location, { headers })
      assert.notInclude(await again.text(), handoffKey)
    })

  test('rejects a first save after the signed-in account changes', async ({ assert }) => {
    const original = await library('original@example.com')
    const switched = await library('switched@example.com')
    const form = new FormData()
    form.append('expectedUserId', String(original.user.id))
    form.append('handoffKey', randomUUID())
    form.append('document', JSON.stringify(createSampleZineDocument({ title: 'Private pages' })))

    const response = await switched.request(urlFor.post('zines.store').url, 'POST', form)
    assert.equal(response.status, 403)
    const quota = await switched.quota()
    assert.equal(quota.usedZines.raw, 0)
  })

  test('rejects image reservations for a different signed-in account', async ({ assert }) => {
    useFakeDisk()
    const original = await library('original@example.com')
    const switched = await library('switched@example.com')
    const form = new FormData()
    form.append('expectedUserId', String(original.user.id))
    form.append('uploadSession', randomUUID())
    form.append(
      'file',
      new Blob([new Uint8Array(TINY_PNG_BYTES)], { type: 'image/png' }),
      'dot.png'
    )

    const response = await switched.request(urlFor.post('zine_assets.store').url, 'POST', form)
    assert.equal(response.status, 403)
    const quota = await switched.quota()
    assert.equal(quota.usedBytes.raw, 0)
  })

  test('rejects a creation lookup after the signed-in account changes', async ({ assert }) => {
    const original = await library('original@example.com')
    const switched = await library('switched@example.com')
    const lookup = urlFor(
      'zine_creations.show',
      { key: randomUUID() },
      { qs: { expectedUserId: original.user.id } }
    )

    const response = await switched.request(lookup, 'GET')
    assert.equal(response.status, 403)
  })

  test('recovers the committed document and version by creation key in the owner’s session', async ({
    assert,
  }) => {
    const owner = await library()
    const other = await library('other@example.com')
    const key = randomUUID()
    const lookup = (account: typeof owner) =>
      account.request(
        urlFor('zine_creations.show', { key }, { qs: { expectedUserId: account.user.id } }),
        'GET'
      )

    assert.equal(await status(lookup(owner)), 204)
    const save = await owner.save(undefined, undefined, 1, key, undefined, key)
    const { data: draft } = (await save.json()) as { data: { id: number } }
    const edit = new FormData()
    edit.append('title', 'Edited in another tab')
    edit.append('expectedVersion', '1')
    const update = await owner.request(
      urlFor.patch('zines.update', { id: draft.id }).url,
      'PATCH',
      edit
    )
    assert.equal(update.status, 200)

    const result = await lookup(owner)
    assert.equal(result.status, 200)
    assert.include(result.headers.get('cache-control'), 'no-store')
    const { data } = (await result.json()) as { data: Data.Zine.Variants['forSaveResult'] }
    assert.equal(data.id, draft.id)
    assert.equal(data.version, 2)
    assert.equal(data.document?.metadata.title, 'Edited in another tab')
    assert.equal(await status(lookup(other)), 204)
  })

  test('returns the active published version when recovering a first save via {$self}')
    .with(['GET', 'POST'])
    .run(async ({ assert }, method) => {
      const owner = await library()
      const key = randomUUID()
      const form = new FormData()
      form.append('expectedUserId', String(owner.user.id))
      form.append('handoffKey', key)
      form.append('document', JSON.stringify(createSampleZineDocument({ title: 'First issue' })))
      const create = () => owner.request(urlFor.post('zines.store').url, 'POST', form)

      const saved = await create()
      assert.equal(saved.status, 200)
      const { data: draft } = (await saved.json()) as { data: Data.Zine.Variants['forSaveResult'] }
      const published = await owner.publish(draft.id)
      assert.equal(published.status, 200)
      const { data: publication } = (await published.json()) as { data: Data.ZinePublication }

      const recovered =
        method === 'GET'
          ? await owner.request(
              urlFor('zine_creations.show', { key }, { qs: { expectedUserId: owner.user.id } }),
              'GET'
            )
          : await create()
      assert.equal(recovered.status, 200)
      const { data } = (await recovered.json()) as { data: Data.Zine.Variants['forSaveResult'] }
      assert.equal(data.id, draft.id)
      assert.isFalse(data.created)
      assert.equal(data.publication?.publicId, publication.publicId)
      assert.equal(data.publication?.publishedVersion, draft.version)
      assert.isTrue(data.publication?.isPubliclyReadable)
    })

  test('charges each pending image once across retries and two intended creations', async ({
    assert,
  }) => {
    useFakeDisk()
    const owner = await library()
    const first = randomUUID()
    const second = randomUUID()
    const png = await owner.upload('png', first)
    const jpeg = await owner.upload('jpeg', second)
    const { data: photo } = (await png.json()) as { data: Data.ZineAsset }
    const { data: portrait } = (await jpeg.json()) as { data: Data.ZineAsset }
    const total = photo.bytes.raw + portrait.bytes.raw

    assert.equal(await status(owner.upload('png', first)), 200)
    const pending = await owner.quota()
    assert.equal(pending.pending?.raw, total)
    const create = (hash: string, key: string) =>
      owner.save(hash, undefined, 1, key, undefined, key)
    const [saved, retried] = await Promise.all([
      create(photo.sha256, first),
      create(photo.sha256, first),
    ])
    assert.equal(saved.status, 200)
    assert.equal(retried.status, 200)
    const partial = await owner.quota()
    assert.equal(partial.usedZines.raw, 1)
    assert.equal(partial.pending?.raw, portrait.bytes.raw)

    assert.equal(await status(create(portrait.sha256, second)), 200)
    const complete = await owner.quota()
    assert.equal(complete.usedZines.raw, 2)
    assert.equal(complete.usedBytes.raw, total)
    assert.isNull(complete.pending)
  })

  test('reuses the existing zine for a repeated handoffKey and clears retry upload reservations', async ({
    assert,
    db: dbAssert,
  }) => {
    useFakeDisk()
    const analytics = useFakePostHog()
    const owner = await library('handoff@example.com')
    const handoffKey = randomUUID()

    const firstUpload = await owner.upload('png', handoffKey)
    assert.equal(firstUpload.status, 200)
    const { data: asset } = (await firstUpload.json()) as { data: Data.ZineAsset }

    const firstSave = await owner.save(
      asset.sha256,
      undefined,
      1,
      handoffKey,
      undefined,
      handoffKey
    )
    assert.equal(firstSave.status, 200)
    const { data: firstZine } = (await firstSave.json()) as {
      data: Data.Zine.Variants['forSaveResult']
    }
    assert.isTrue(firstZine.created)

    const retryUpload = await owner.upload('png', handoffKey)
    assert.equal(retryUpload.status, 200)
    const usage = await owner.quota()
    assert.equal(usage.usedBytes.raw, asset.bytes.raw)

    const retrySave = await owner.save(
      asset.sha256,
      undefined,
      1,
      handoffKey,
      undefined,
      handoffKey
    )
    assert.equal(retrySave.status, 200)
    const { data: retriedZine } = (await retrySave.json()) as {
      data: Data.Zine.Variants['forSaveResult']
    }
    assert.equal(retriedZine.id, firstZine.id)
    assert.isFalse(retriedZine.created)
    await dbAssert.assertCount('zines', 1)

    assert.equal(await status(owner.destroy(firstZine.id)), 302)
    const afterRetry = await owner.quota()
    assert.equal(afterRetry.usedBytes.raw, 0)
    assert.isNull(afterRetry.pending)
    assert.lengthOf(
      analytics.events.filter((event) => event.event === 'zine_cloud_created'),
      1
    )
  })

  test('saves once when a sign-in attempt is retried with {count} fanzines on {plan}')
    .with(formerFanzineLimits)
    .run(async ({ assert }, { count, grant }) => {
      useFakeDisk()
      const owner = await library()
      await grant?.(owner.user)
      await seedDraftZinesForUser(owner.user, count)
      const handoffKey = randomUUID()

      const firstSave = await owner.save(undefined, undefined, 1, undefined, undefined, handoffKey)
      assert.equal(firstSave.status, 200)
      const { data: firstZine } = (await firstSave.json()) as {
        data: Data.Zine.Variants['forSaveResult']
      }
      assert.isTrue(firstZine.created)

      const retrySave = await owner.save(undefined, undefined, 1, undefined, undefined, handoffKey)
      assert.equal(retrySave.status, 200)
      const { data: retriedZine } = (await retrySave.json()) as {
        data: Data.Zine.Variants['forSaveResult']
      }
      assert.equal(retriedZine.id, firstZine.id)
      assert.isFalse(retriedZine.created)
      const usage = await owner.quota()
      assert.equal(usage.usedZines.raw, count + 1)
    })

  test('scopes handoffKey uniqueness per user', async ({ assert, db: dbAssert }) => {
    useFakeDisk()
    const firstOwner = await library('first-handoff@example.com')
    const secondOwner = await library('second-handoff@example.com')
    const sharedHandoffKey = randomUUID()

    const firstSave = await firstOwner.save(
      undefined,
      undefined,
      1,
      undefined,
      undefined,
      sharedHandoffKey
    )
    assert.equal(firstSave.status, 200)
    const { data: firstZine } = (await firstSave.json()) as {
      data: Data.Zine.Variants['forSaveResult']
    }

    const secondSave = await secondOwner.save(
      undefined,
      undefined,
      1,
      undefined,
      undefined,
      sharedHandoffKey
    )
    assert.equal(secondSave.status, 200)
    const { data: secondZine } = (await secondSave.json()) as {
      data: Data.Zine.Variants['forSaveResult']
    }

    assert.isTrue(firstZine.created)
    assert.isTrue(secondZine.created)
    assert.notEqual(secondZine.id, firstZine.id)
    await dbAssert.assertCount('zines', 2)
  })
})

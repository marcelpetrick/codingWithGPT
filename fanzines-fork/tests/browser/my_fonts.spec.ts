import limiter from '@adonisjs/limiter/services/main'
import { test, timeTravel } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { FREE_MAX_ASSET_BYTES_PER_USER } from '#values/zine_limits'
import { grantProAnnual, seedAssetsSummingToBytes } from '#tests/helpers/entitlement_fixtures'
import { status } from '#tests/helpers/image_quota'
import { sizedPng } from '#tests/helpers/zine_fixtures'
import {
  alternateRegular,
  bold,
  chooseLocalFont,
  fontPickerViews,
  fontLibrary,
  loseFontConnection,
  holdOlderFontLookup,
  libraryWithOlderStyle,
  regular,
  otherFamily,
  openCoverLibrary,
  openFontUpgrade,
  submitFontFromCover,
  submitMixedFamilies,
  tryFontFromCover,
} from '#tests/helpers/my_fonts'
import { openPageCacheEditor } from '#tests/helpers/pwa'
import { useFakeDisk } from '#tests/helpers/drive'

test.group('My fonts', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(() => () => limiter.clear(['memory']))

  test('the selection groups interleaved styles by internal family regardless of filename', async (ctx) => {
    const { page, dialog, picker } = await openCoverLibrary(ctx, await UserFactory.create())
    await picker.setInputFiles([
      { name: 'one.ttf', mimeType: 'font/ttf', buffer: regular },
      { name: 'two.ttf', mimeType: 'font/ttf', buffer: otherFamily },
      { name: 'three.ttf', mimeType: 'font/ttf', buffer: bold },
    ])
    const source = dialog.getByRole('group', { name: 'Source Code Pro', exact: true })
    await page.assertElementsCount(source, 1)
    await page.assertVisible(source.getByText('Regular', { exact: true }))
    await page.assertVisible(source.getByText('Bold', { exact: true }))
    const bangers = dialog.getByRole('group', { name: 'Bangers', exact: true })
    await page.assertVisible(bangers.getByText('two.ttf', { exact: true }))
  })

  test('the Free family limit identifies the rejected file in a batch', async (ctx) => {
    const { page, dialog } = await submitMixedFamilies(ctx)
    const rejected = dialog.getByRole('group', { name: 'Bangers-Regular.ttf', exact: true })
    await page.assertVisible(
      rejected.getByText('Free includes one family. You can add other styles of that family.', {
        exact: true,
      })
    )
  })

  test('a rejected family does not prevent later styles from reaching My fonts', async (ctx) => {
    const { page, dialog } = await submitMixedFamilies(ctx)
    await page.assertVisible(
      dialog.getByRole('button', { name: 'Preview Source Code Pro · Bold', exact: true })
    )
    await page.assertVisible(
      dialog.getByRole('button', { name: 'Preview Source Code Pro · Regular', exact: true })
    )
  })

  test('a {kind} in one selection needs no extra confirmation')
    .with([
      { kind: 'duplicate', buffer: regular, reason: 'Skipped. This file is already selected.' },
      {
        kind: 'conflicting version',
        buffer: alternateRegular,
        reason: 'A different file already uses this family and style.',
      },
    ])
    .run(async (ctx, { buffer, reason }) => {
      const { page, dialog, picker } = await openCoverLibrary(ctx, await UserFactory.create())
      await picker.setInputFiles([
        { name: 'first.ttf', mimeType: 'font/ttf', buffer: regular },
        { name: 'second.ttf', mimeType: 'font/ttf', buffer },
      ])
      const second = dialog.getByRole('group', { name: 'second.ttf', exact: true })
      await page.assertVisible(second.getByText(reason, { exact: true }))
      await page.assertNotExists(second.getByRole('checkbox'))
      await dialog.getByRole('checkbox').check()
      await page.assertNotDisabled(
        dialog.getByRole('button', { name: 'Add to My fonts', exact: true })
      )
    })

  test('a smaller version can be confirmed after the first exceeds storage', async (ctx) => {
    useFakeDisk()
    const user = await UserFactory.create()
    await seedAssetsSummingToBytes(user, FREE_MAX_ASSET_BYTES_PER_USER - regular.length)
    const { page, dialog, picker, confirm } = await openCoverLibrary(ctx, user)
    await picker.setInputFiles([
      { name: 'large.ttf', mimeType: 'font/ttf', buffer: alternateRegular },
      { name: 'small.ttf', mimeType: 'font/ttf', buffer: regular },
    ])
    await confirm()
    const smaller = dialog.getByRole('group', { name: 'small.ttf', exact: true })
    await smaller
      .getByRole('button', { name: 'Use this smaller file instead', exact: true })
      .click()
    const add = dialog.getByRole('button', { name: 'Add to My fonts', exact: true })
    await page.assertDisabled(add)
    await smaller.getByRole('checkbox').check()
    await add.click()
    await page.assertVisible(smaller.getByText('Font added.', { exact: true }))
  })

  test('the image upload rate limit explains when to retry a font', async (ctx) => {
    useFakeDisk()
    const owner = await fontLibrary()
    const { page, dialog, choose, confirm } = await openCoverLibrary(ctx, owner.user)
    await choose(regular)
    for (let batch = 0; batch < 12; batch++) {
      await Promise.all(Array.from({ length: 10 }, () => owner.upload()))
    }
    await confirm()
    await page.assertVisible(
      dialog.getByText('Too many uploads. Wait a minute and retry.', { exact: true })
    )
  })

  test('retry saves the notices entered before the interruption', async (ctx) => {
    useFakeDisk()
    const owner = await fontLibrary()
    const { page, dialog, choose, confirm } = await openCoverLibrary(ctx, owner.user)
    await choose(regular)
    const notices = dialog.getByRole('textbox')
    await notices.fill('SIL Open Font License')
    await loseFontConnection(page, 'before')
    await confirm()
    const retry = dialog.getByRole('button', {
      name: 'Retry failed uploads',
      exact: true,
      disabled: false,
    })
    await page.assertVisible(retry)
    await page.assertInputValue(notices, 'SIL Open Font License')
    await retry.click()
    await page.assertVisible(dialog.getByText('Font added.', { exact: true }))
    const [font] = await owner.fonts()
    // flow-allow flow-design-tests: saved notices are private and have no browser or API read surface.
    await ctx.db.assertHas('font_packaging_confirmations', {
      font_file_id: font.id,
      notices: 'SIL Open Font License',
    })
  })

  test('a version conflicting with a library style is identified before confirmation', async (ctx) => {
    useFakeDisk()
    const owner = await fontLibrary()
    await owner.add(regular)
    const { page, dialog, choose } = await openCoverLibrary(ctx, owner.user)
    await choose(alternateRegular)
    await page.assertVisible(
      dialog.getByText('A different file already uses this family and style.', { exact: true })
    )
    await page.assertNotExists(dialog.getByRole('checkbox'))
  })

  test('reconnecting keeps failed styles available for retry', async (ctx) => {
    useFakeDisk()
    const { page, dialog, picker, choose, confirm } = await openCoverLibrary(
      ctx,
      await UserFactory.create()
    )
    await choose(regular)
    await loseFontConnection(page, 'before')
    await confirm()
    const retry = dialog.getByRole('button', {
      name: 'Retry failed uploads',
      exact: true,
      disabled: false,
    })
    await page.assertVisible(retry)
    await ctx.browserContext.setOffline(true)
    await page.assertNotExists(picker)
    await ctx.browserContext.setOffline(false)
    await page.assertVisible(retry)
    await retry.click()
    await page.assertVisible(dialog.getByText('Font added.', { exact: true }))
  })

  test('retry reports a saved style as skipped after losing its response', async (ctx) => {
    useFakeDisk()
    const { page, dialog, picker } = await openCoverLibrary(ctx, await UserFactory.create())
    await picker.setInputFiles([
      { name: 'regular.ttf', mimeType: 'font/ttf', buffer: regular },
      { name: 'bold.ttf', mimeType: 'font/ttf', buffer: bold },
    ])
    await dialog.getByRole('checkbox').first().check()
    await dialog.getByRole('checkbox').last().check()
    await loseFontConnection(page, 'after')
    await dialog.getByRole('button', { name: 'Add to My fonts', exact: true }).click()
    await page.assertVisible(dialog.getByText('Added 1 · Skipped 0 · Failed 1', { exact: true }))
    await dialog.getByRole('button', { name: 'Retry failed uploads', exact: true }).click()
    await page.assertVisible(dialog.getByText('Added 1 · Skipped 1 · Failed 0', { exact: true }))
  })

  test('Back keeps a blank editor’s private font names hidden after session expiry', async (ctx) => {
    useFakeDisk()
    const owner = await fontLibrary()
    await owner.add(regular)
    const { page, session } = await openPageCacheEditor(ctx, owner.user)
    await page.getByRole('button', { name: 'Text', exact: true }).click()
    await page.getByRole('button', { name: 'My fonts', exact: true }).click()
    const preview = page.getByRole('button', {
      name: 'Preview Source Code Pro · Regular',
      exact: true,
    })
    await preview.waitFor()
    ctx.assert.equal(new URL(page.url()).pathname, ctx.route('localized.editor', { locale: 'en' }))

    page.once('dialog', (dialog) => dialog.accept())
    // flow-allow testing.md: a full navigation freezes the editor in Chromium's back-forward cache.
    await page.goto('/offline.html')
    await session.clearCookies()
    await page.goBack({ waitUntil: 'commit' })
    // flow-allow testing.md: retrying until hidden would miss a private name visible on restoration.
    ctx.assert.isFalse(await preview.isVisible())
    await page
      .getByRole('button', { name: 'Retry', exact: true, disabled: false })
      .waitFor({ timeout: 5000 })
    await page
      .getByRole('heading', { name: 'Private tab locked', exact: true })
      .waitFor({ timeout: 5000 })
  })

  test('a keyboard upload confirms the font was added', async (ctx) => {
    const { page, dialog } = await submitFontFromCover(ctx)
    await page.assertVisible(dialog.getByText('Font added.', { exact: true }))
  })

  test('a damaged file is identified before confirming the valid styles', async (ctx) => {
    const { page, dialog, picker } = await openCoverLibrary(ctx, await UserFactory.create())
    await picker.setInputFiles([
      { name: 'regular.ttf', mimeType: 'font/ttf', buffer: regular },
      { name: 'damaged.ttf', mimeType: 'font/ttf', buffer: regular.subarray(0, 100) },
    ])
    const damaged = dialog.getByRole('group', { name: 'damaged.ttf', exact: true })
    await page.assertVisible(
      damaged.getByText('Choose a valid static TTF or OTF up to 15 MB.', { exact: true })
    )
    await page.assertNotExists(damaged.getByRole('checkbox'))
  })

  test('a second device can preview {$self} from a selection with a damaged file')
    .with(['Regular', 'Bold'])
    .run(async (ctx, style) => {
      useFakeDisk()
      const user = await UserFactory.create()
      const first = await openCoverLibrary(ctx, user)
      await first.picker.setInputFiles([
        { name: 'regular.ttf', mimeType: 'font/ttf', buffer: regular },
        { name: 'damaged.ttf', mimeType: 'font/ttf', buffer: regular.subarray(0, 100) },
        { name: 'bold.ttf', mimeType: 'font/ttf', buffer: bold },
      ])
      await first.dialog.getByRole('checkbox').first().check()
      await first.dialog.getByRole('checkbox').last().check()
      await first.dialog.getByRole('button', { name: 'Add to My fonts', exact: true }).click()
      await first.dialog
        .getByRole('button', { name: 'Preview Source Code Pro · Bold', exact: true })
        .waitFor()
      const second = await ctx.browser.newContext({
        baseURL: `http://${process.env.HOST}:${process.env.PORT}`,
      })
      ctx.cleanup(() => second.close())
      await second.initiateSession({ domain: process.env.HOST })
      await second.loginAs(user)
      const page = await second.visit(ctx.route('localized.editor', { locale: 'en' }))
      await page.getByRole('button', { name: 'Text', exact: true }).click()
      await page.getByRole('button', { name: 'My fonts', exact: true }).press('Enter')
      const dialog = page.getByRole('dialog', { name: 'My fonts', exact: true })
      await dialog
        .getByRole('button', { name: `Preview Source Code Pro · ${style}`, exact: true })
        .click()
      await page.assertVisible(dialog.getByText(`Source Code Pro · ${style}`, { exact: true }))
      await page.assertVisible(dialog.getByText('Aa Éé Ññ 123', { exact: true }))
    })
    .timeout(40000)

  test('adding styles stays disabled until every packaging permission is confirmed', async (ctx) => {
    const { page, dialog, picker } = await openCoverLibrary(ctx, await UserFactory.create())
    await picker.setInputFiles([
      app.makePath('tests/fixtures/fonts/SourceCodePro-Regular.ttf'),
      app.makePath('tests/fixtures/fonts/SourceCodePro-Bold.ttf'),
    ])
    const submit = dialog.getByRole('button', { name: 'Add to My fonts', exact: true })
    await page.assertDisabled(submit)
    await dialog.getByRole('checkbox').first().press('Space')
    await page.assertDisabled(submit)
    await dialog.getByRole('checkbox').last().press('Space')
    await page.assertNotDisabled(submit)
  })

  test('Escape returns focus to My fonts after requesting a library preview', async (ctx) => {
    useFakeDisk()
    const owner = await fontLibrary()
    await owner.add(regular)
    const { page, dialog } = await openCoverLibrary(ctx, owner.user)
    await dialog
      .getByRole('button', { name: 'Preview Source Code Pro · Regular', exact: true })
      .click()
    await page.keyboard.press('Escape')
    await page.assertVisible(
      page.getByRole('button', { name: 'My fonts', exact: true }).and(page.locator(':focus'))
    )
  })

  test('scrolling back to a local style restores its sample', async (ctx) => {
    const { page, dialog, picker } = await openCoverLibrary(ctx, await UserFactory.create())
    await picker.setInputFiles([
      app.makePath('tests/fixtures/fonts/SourceCodePro-Regular.ttf'),
      app.makePath('tests/fixtures/fonts/SourceCodePro-Bold.ttf'),
      app.makePath('tests/fixtures/fonts/SourceCodePro-It.otf'),
      app.makePath('tests/fixtures/fonts/NotoSansThaana-Regular.ttf'),
    ])
    const first = dialog.getByRole('group', { name: 'SourceCodePro-Regular.ttf', exact: true })
    const last = dialog.getByRole('group', { name: 'NotoSansThaana-Regular.ttf', exact: true })
    await page.assertVisible(first.getByText('Aa Éé Ññ 123', { exact: true }))
    await last.scrollIntoViewIfNeeded()
    await page.assertVisible(last.getByText('ހށނރބޅކއވމފދ', { exact: true }))
    await first.scrollIntoViewIfNeeded()
    await page.assertVisible(first.getByText('Aa Éé Ññ 123', { exact: true }))
  })

  test('a local preview appears while older library styles are loading', async (ctx) => {
    const { page, dialog, release } = await holdOlderFontLookup(ctx, bold)
    try {
      await page.assertVisible(dialog.getByText('Aa Éé Ññ 123', { exact: true }))
    } finally {
      release()
    }
  })

  test('uploading {kind} finishes while the older library styles are still loading')
    .with([
      { kind: 'a new style', file: bold, result: 'Font added.' },
      { kind: 'a duplicate', file: regular, result: 'This file is already in My fonts.' },
      {
        kind: 'a conflicting version',
        file: alternateRegular,
        result: 'A different file already uses this family and style.',
      },
    ])
    .run(async (ctx, { file, result }) => {
      const { page, dialog, picker, confirm, release } = await holdOlderFontLookup(ctx, file)
      try {
        await page.assertNotDisabled(picker)
        await page.assertNotDisabled(dialog.getByRole('checkbox'))
        await confirm()
        await page.assertVisible(dialog.getByText(result, { exact: true }))
      } finally {
        release()
      }
    })

  test('the selection survives a disconnect while older library styles are loading', async (ctx) => {
    const { page, dialog, picker, release } = await holdOlderFontLookup(ctx, regular)
    try {
      await ctx.browserContext.setOffline(true)
      await page.assertNotExists(picker)
    } finally {
      release()
      await ctx.browserContext.setOffline(false)
    }
    await page.assertVisible(dialog.getByText('This file is already in My fonts.', { exact: true }))
    await page.assertNotExists(dialog.getByRole('checkbox'))
  })

  test('a local preview survives a failed lookup of older library styles', async (ctx) => {
    const owner = await libraryWithOlderStyle()
    const { page, dialog, choose } = await openCoverLibrary(ctx, owner.user)
    await page.route('**/my-fonts?*', (route) => route.abort('connectionfailed'), { times: 1 })
    await choose(bold)
    await page.assertVisible(dialog.getByRole('alert'))
    await page.assertVisible(dialog.getByText('Source Code Pro · Bold', { exact: true }))
    await page.assertVisible(dialog.getByText('Aa Éé Ññ 123', { exact: true }))
  })

  test('a copy of an older style is skipped even when a new version comes first', async (ctx) => {
    const owner = await libraryWithOlderStyle()
    const { page, dialog, picker } = await openCoverLibrary(ctx, owner.user)
    await picker.setInputFiles([
      { name: 'new.ttf', mimeType: 'font/ttf', buffer: alternateRegular },
      { name: 'original.ttf', mimeType: 'font/ttf', buffer: regular },
    ])
    const original = dialog.getByRole('group', { name: 'original.ttf', exact: true })
    await page.assertVisible(
      original.getByText('This file is already in My fonts.', { exact: true })
    )
    await page.assertNotExists(dialog.getByRole('checkbox'))
  })

  test('a creator can load and preview an older font on the second page', async ({
    browserContext,
    visit,
    route,
  }) => {
    const owner = await libraryWithOlderStyle()
    await browserContext.initiateSession({ domain: process.env.HOST })
    await browserContext.loginAs(owner.user)
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.getByRole('button', { name: 'Text', exact: true }).click()
    await page.getByRole('button', { name: 'My fonts', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'My fonts', exact: true })
    const more = dialog.getByRole('button', { name: 'Show more fonts', exact: true })
    const older = dialog.getByRole('button', {
      name: 'Preview Source Code Pro · Regular',
      exact: true,
    })
    await page.assertVisible(more)
    await page.assertNotExists(older)
    await more.click()
    await older.click()
    await page.assertVisible(dialog.getByText('Source Code Pro · Regular', { exact: true }))
    await page.assertVisible(dialog.getByText('Aa Éé Ññ 123', { exact: true }))
    await page.assertNotExists(more)
  })

  test('{locale} retries only the interrupted style by keyboard on {device}')
    .with(fontPickerViews)
    .run(async (ctx, row) => {
      useFakeDisk()
      const { page, dialog, tab } = await chooseLocalFont(ctx, row, [
        'SourceCodePro-It.otf',
        'SourceCodePro-Bold.ttf',
      ])
      const italic = dialog.getByRole('group', { name: 'SourceCodePro-It.otf', exact: true })
      const boldStyle = dialog.getByRole('group', { name: 'SourceCodePro-Bold.ttf', exact: true })
      await page.assertVisible(italic)
      // From Close, tab past the picker and the first notices field.
      await page.keyboard.press(tab)
      await page.keyboard.press(tab)
      await page.keyboard.press(tab)
      await page.assertVisible(italic.getByRole('checkbox').and(page.locator(':focus')))
      await page.keyboard.press('Space')
      await page.keyboard.press(tab)
      await page.keyboard.press(tab)
      await page.assertVisible(boldStyle.getByRole('checkbox').and(page.locator(':focus')))
      await page.keyboard.press('Space')
      await page.keyboard.press(tab)
      await page.assertVisible(
        dialog.getByRole('button', { name: row.add, exact: true }).and(page.locator(':focus'))
      )
      await loseFontConnection(page, 'before')
      await page.keyboard.press('Enter')
      await page.assertVisible(italic.getByText(row.failed, { exact: true }))
      await page.assertVisible(boldStyle.getByText(row.added, { exact: true }))
      const retry = dialog.getByRole('button', { name: row.retry, exact: true, disabled: false })
      await page.assertVisible(retry)
      // Upload returns focus to Close. Tab through the picker and notices to permission.
      await page.keyboard.press(tab)
      await page.keyboard.press(tab)
      await page.keyboard.press(tab)
      await page.assertVisible(italic.getByRole('checkbox').and(page.locator(':focus')))
      await page.keyboard.press(tab)
      await page.assertVisible(retry.and(page.locator(':focus')))
      await page.keyboard.press('Enter')
      await page.assertVisible(italic.getByText(row.added, { exact: true }))
      await page.assertVisible(boldStyle.getByText(row.added, { exact: true }))
    })

  test('{locale} previews a local file on {device}')
    .with(fontPickerViews)
    .run(async (ctx, row) => {
      const { page, dialog } = await chooseLocalFont(ctx, row)
      await page.assertVisible(dialog.getByText('Source Code Pro · Italic', { exact: true }))
    })

  test('{locale} Tab reaches the submit button on {device}')
    .with(fontPickerViews)
    .run(async (ctx, row) => {
      const { page, dialog, tab } = await chooseLocalFont(ctx, row)
      await dialog.getByRole('checkbox').press('Space')
      await page.keyboard.press(tab)
      const submit = dialog.getByRole('button', { name: row.add, exact: true })
      await page.assertVisible(submit.and(page.locator(':focus')))
    })

  test('{locale} Escape returns focus to the inspector on {device}')
    .with(fontPickerViews)
    .run(async (ctx, row) => {
      const { page, dialog, trigger } = await chooseLocalFont(ctx, row)
      await dialog.getByRole('checkbox').press('Escape')
      await page.assertVisible(trigger.and(page.locator(':focus')))
    })

  test('guests see sign-in guidance instead of the font picker', async ({ visit, route }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.getByRole('button', { name: 'Text', exact: true }).click()
    await page.getByRole('button', { name: 'My fonts', exact: true }).click()
    await page.assertVisible(
      page.getByText(
        'Sign in and connect to the internet to use My fonts. You can keep editing with the built-in fonts.',
        { exact: true }
      )
    )
    await page.assertNotExists(page.getByLabel('Choose fonts', { exact: true }))
  })

  test('guests can edit the cover after closing My fonts', async ({ visit, route }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.getByRole('button', { name: 'Text', exact: true }).click()
    await page.getByRole('button', { name: 'My fonts', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'My fonts', exact: true })
    await dialog.waitFor()
    await page.keyboard.press('Escape')
    await dialog.waitFor({ state: 'hidden' })

    const text = page.getByLabel('Edit the zine text', { exact: true })
    await text.fill('Guest cover')
    await text.press('Control+Enter')
    await page.assertNotVisible(text)
    await page.getByTestId('active-page').dblclick({ position: { x: 180, y: 125 } })
    await page.assertVisible(text)
    await page.assertInputValue(text, 'Guest cover')
  })

  test('going offline hides the library until the connection returns', async ({
    browserContext,
    visit,
    route,
  }) => {
    const user = await UserFactory.create()
    await browserContext.initiateSession({ domain: process.env.HOST })
    await browserContext.loginAs(user)
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.getByRole('button', { name: 'Text', exact: true }).click()
    await page.getByRole('button', { name: 'My fonts', exact: true }).click()
    const picker = page.getByLabel('Choose fonts', { exact: true })
    await page.assertVisible(
      page.getByText('No fonts yet. Choose a file to preview it here.', { exact: true })
    )
    await browserContext.setOffline(true)
    await page.assertVisible(
      page.getByText(
        'Sign in and connect to the internet to use My fonts. You can keep editing with the built-in fonts.',
        { exact: true }
      )
    )
    await page.assertNotExists(picker)
    await browserContext.setOffline(false)
    await page.assertVisible(
      page.getByText('No fonts yet. Choose a file to preview it here.', { exact: true })
    )
  })

  test('previews a face without Latin letters using its own alphabet', async ({
    visit,
    route,
    browserContext,
  }) => {
    const user = await UserFactory.create()
    await browserContext.initiateSession({ domain: process.env.HOST })
    await browserContext.loginAs(user)
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.getByRole('button', { name: 'Text', exact: true }).click()
    await page.getByRole('button', { name: 'My fonts', exact: true }).press('Enter')
    const dialog = page.getByRole('dialog', { name: 'My fonts', exact: true })
    const picker = dialog.getByLabel('Choose fonts', { exact: true })
    await page.assertNotDisabled(picker)
    await picker.setInputFiles(app.makePath('tests/fixtures/fonts/NotoSansThaana-Regular.ttf'))
    await page.assertVisible(dialog.getByText('ހށނރބޅކއވމފދ', { exact: true }))
  })

  test('reverse tab after selecting a font stays inside My fonts', async ({
    browser,
    visit,
    route,
    browserContext,
  }) => {
    const user = await UserFactory.create()
    await browserContext.initiateSession({ domain: process.env.HOST })
    await browserContext.loginAs(user)
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.getByRole('button', { name: 'Text', exact: true }).click()
    await page.getByRole('button', { name: 'My fonts', exact: true }).press('Enter')
    const dialog = page.getByRole('dialog', { name: 'My fonts', exact: true })
    const picker = dialog.getByLabel('Choose fonts', { exact: true })
    await page.assertNotDisabled(picker)
    await picker.setInputFiles(app.makePath('tests/fixtures/fonts/SourceCodePro-Regular.ttf'))
    await page.assertVisible(dialog.getByText('Source Code Pro · Regular', { exact: true }))
    const webkit = process.platform === 'darwin' && browser.browserType().name() === 'webkit'
    await page.keyboard.press(webkit ? 'Alt+Shift+Tab' : 'Shift+Tab')
    await page.assertVisible(dialog.getByRole('checkbox').and(page.locator(':focus')))
  })

  test('uploading a font from an open file does not create a cloud fanzine', async (ctx) => {
    await submitFontFromCover(ctx)
    const dashboard = await ctx.visit(ctx.route('localized.zines.index', { locale: 'en' }))
    await dashboard.assertVisible(dashboard.getByText('No saved fanzines yet', { exact: true }))
  })

  test('the dashboard meter includes fonts after a library upload', async (ctx) => {
    useFakeDisk()
    const owner = await fontLibrary()
    await owner.createImageDraft(sizedPng(1))
    await owner.add(regular)
    await ctx.browserContext.initiateSession({ domain: process.env.HOST })
    await ctx.browserContext.loginAs(owner.user)
    const dashboard = await ctx.visit(ctx.route('localized.zines.index', { locale: 'en' }))
    const meter = dashboard.getByRole('meter', { name: 'Image and font storage', exact: true })
    await dashboard.assertVisible(meter.getByText('1.2MB / 50MB', { exact: true }))
  })

  test('a title edit saves when a library font puts an expired Pro account over quota', async ({
    browserContext,
    visit,
    route,
    assert,
  }) => {
    useFakeDisk()
    const owner = await fontLibrary()
    await grantProAnnual(owner.user)
    const { id, bytes } = await owner.createImageDraft()
    await seedAssetsSummingToBytes(owner.user, FREE_MAX_ASSET_BYTES_PER_USER - bytes)
    assert.equal(await status(owner.add(regular)), 200)
    timeTravel('31 days')

    await browserContext.initiateSession({ domain: process.env.HOST })
    await browserContext.loginAs(owner.user)
    const page = await visit(route('localized.zines.edit', { locale: 'en', id }))
    const title = page.getByTestId('editor-title-input')
    await title.fill('After Pro')
    await title.press('Control+s')
    await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')

    const dashboard = await visit(route('localized.zines.index', { locale: 'en' }))
    await dashboard.assertTextContains(dashboard.getByRole('meter'), '50.2MB / 50MB')
    await dashboard.assertVisible(
      dashboard.getByRole('heading', { name: 'After Pro', exact: true })
    )
  })

  test('the family limit opens Pro in a new tab in the editor language', async (ctx) => {
    const { pro } = await openFontUpgrade(ctx)
    await pro.waitForURL(
      (url) => url.pathname === ctx.route('localized.pro_pages.show', { locale: 'en' })
    )
    await pro.close()
  })

  test('closing the Pro tab leaves My fonts open in the editor', async (ctx) => {
    const { page, dialog, pro } = await openFontUpgrade(ctx)
    await pro.close()
    await page.assertVisible(dialog)
  })

  test('a creator can return to the library after reaching the family limit', async (ctx) => {
    useFakeDisk()
    const owner = await fontLibrary()
    await owner.add(regular)
    const { page, dialog, choose, confirm } = await openCoverLibrary(ctx, owner.user)
    await choose(otherFamily)
    await confirm()
    await dialog.getByRole('button', { name: 'Manage fonts', exact: true }).click()
    await page.assertVisible(
      dialog.getByRole('button', { name: 'Preview Source Code Pro · Regular', exact: true })
    )
  })

  test('selecting an existing font skips the packaging prompt', async (ctx) => {
    useFakeDisk()
    const owner = await fontLibrary()
    await owner.add(regular)
    const { page, dialog, choose } = await openCoverLibrary(ctx, owner.user)
    await choose(regular)
    await page.assertVisible(dialog.getByText('This file is already in My fonts.', { exact: true }))
    await page.assertNotExists(dialog.getByRole('checkbox'))
  })

  const outcomes = [
    { outcome: 'invalid', message: 'Choose a valid static TTF or OTF up to 15 MB.' },
    { outcome: 'duplicate', message: 'This file is already in My fonts.' },
    {
      outcome: 'family',
      message: 'Free includes one family. You can add other styles of that family.',
    },
    {
      outcome: 'storage',
      message: 'There isn’t enough space for this font. Images and fonts share your storage.',
    },
    { outcome: 'added', message: 'Font added.' },
  ]

  test('the open file stays in this tab after the library reports {outcome}')
    .with(outcomes)
    .run(async (ctx, result) => {
      const page = await tryFontFromCover(ctx, result)
      await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')
    })

  test('the open cover remains editable after the library reports {outcome}')
    .with(outcomes)
    .run(async (ctx, result) => {
      const page = await tryFontFromCover(ctx, result)
      const cover = page.getByTestId('active-page')
      const position = { x: 180, y: 125 }
      await cover.dblclick({ position })
      const text = page.getByLabel('Edit the zine text', { exact: true })
      await text.press('End')
      await text.press('!')
      await text.press('Control+Enter')
      await page.assertNotVisible(text)
      await cover.dblclick({ position })
      await page.assertVisible(text)
      await page.assertInputValue(text, 'From disk!')
    })
})

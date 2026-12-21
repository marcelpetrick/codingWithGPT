/*
|--------------------------------------------------------------------------
| Routes file
|--------------------------------------------------------------------------
|
| The routes file is used for defining the HTTP routes.
|
*/

import router from '@adonisjs/core/services/router'
import { controllers } from '#generated/controllers'
import { middleware } from '#start/kernel'
import {
  billingCheckoutThrottle,
  polarWebhookThrottle,
  publicZineReadThrottle,
  supportMessageThrottle,
  zineAssetUploadThrottle,
  zinePublishThrottle,
  zineWriteThrottle,
} from '#start/limiter'
import { LOCALE_MATCHER } from '#values/locales'
import { SOCIAL_PROVIDER_MATCHER } from '#values/social_providers'
import { SHA256_HEX_PATTERN } from '../shared/fanzine/document.js'

const SHA256_MATCHER = SHA256_HEX_PATTERN
const PUBLIC_ID_MATCHER = /^[A-Za-z0-9_-]{8,32}$/

router.get('/health', ({ response }) => response.ok({ status: 'ok' })).as('health')
router.get('/.well-known/agent-card.json', [controllers.ShowAgentCard])

router.get('/llms.txt', [controllers.ShowLlmIndex])
router.get('/pricing.md', [controllers.ShowPricing])

router.on('/').renderInertia('home', {}).as('home')
router.get('/editor', [controllers.Zines, 'create']).as('editor')
router.on('/templates').renderInertia('templates', {}).as('templates')
router.on('/plantillas').redirect('templates', {}, { status: 301 })
router.on('/guide').renderInertia('guide', {}).as('guide')
router.on('/electric-zine-maker-alternative').renderInertia('comparison', {}).as('comparison')
router.on('/guia').redirect('guide', {}, { status: 301 })
router.on('/como-hacer-un-fanzine').redirect('guide', {}, { status: 301 })
router.on('/privacy').renderInertia('legal/privacy', {}).as('privacy')
router.on('/terms').renderInertia('legal/terms', {}).as('terms')
router.get('/pro', [controllers.ProPages, 'show'])
router.get('/support', [controllers.SupportMessages, 'create'])
router.post('/support', [controllers.SupportMessages, 'store']).use(supportMessageThrottle)
router.on('/soporte').redirect('support_messages.create', {}, { status: 301 })

router
  .group(() => {
    router.get('/login', [controllers.Sessions, 'create'])
    router.get('/signup', [controllers.Accounts, 'create'])
  })
  .use(middleware.guest())

router
  .group(() => {
    router.get('/session', [controllers.Sessions, 'show'])
    router.delete('/logout', [controllers.Sessions, 'destroy'])
  })
  .use(middleware.auth())

router
  .group(() => {
    router.post('/oauth/:provider/redirect', [controllers.SocialAuth, 'redirect'])
    router.get('/oauth/:provider/callback', [controllers.SocialAuth, 'callback'])
  })
  .where('provider', SOCIAL_PROVIDER_MATCHER)

router
  .resource('my-fonts', controllers.MyFonts)
  .only(['index', 'store', 'show'])
  .where('id', router.matchers.number())
  .use('*', middleware.auth())
  .use('store', zineAssetUploadThrottle)

router
  .get('/my-fonts/:id/notices', [controllers.FontNotices, 'show'])
  .where('id', router.matchers.number())
  .use(middleware.auth())

// Cloud drafts & assets (authenticated, owner-scoped)
router
  .resource('zines', controllers.Zines)
  .only(['index', 'show', 'edit', 'store', 'update', 'destroy'])
  .where('id', router.matchers.number())
  .use('*', middleware.auth())
  .use(['store', 'update', 'destroy'], zineWriteThrottle)

router
  .post('/zines/:id/duplicates', [controllers.ZineDuplicates, 'store'])
  .where('id', router.matchers.number())
  .use([middleware.auth(), zineWriteThrottle])

router
  .get('/zines/:id/cover', [controllers.ZineCovers, 'show'])
  .where('id', router.matchers.number())
  .use(middleware.auth())

router
  .get('/zine-creations/:key', [controllers.ZineCreations, 'show'])
  .where('key', router.matchers.uuid())
  .use(middleware.auth())

router
  .group(() => {
    router.post('/zine-assets', [controllers.ZineAssets, 'store'])
    router.post('/zine-font-uploads', [controllers.ZineFontUploads, 'store'])
  })
  .use([middleware.auth(), zineAssetUploadThrottle])

router
  .delete('/zine-font-uploads/:session', [controllers.ZineFontUploads, 'destroy'])
  .where('session', router.matchers.uuid())
  .use([middleware.auth(), zineWriteThrottle])

router
  .delete('/zines/:zine_id/upload-reservations/:editor', [
    controllers.ZineUploadReservations,
    'destroy',
  ])
  .where('zine_id', router.matchers.number())
  .where('editor', router.matchers.uuid())
  .use([middleware.auth(), zineWriteThrottle])

router
  .group(() => {
    router.get('/assets/:sha256', [controllers.ZineDraftAssets, 'show'])
    router.get('/fonts/:sha256', [controllers.ZineDraftFonts, 'show'])
  })
  .prefix('/zines/:zine_id')
  .where('zine_id', router.matchers.number())
  .where('sha256', SHA256_MATCHER)
  .use(middleware.auth())

router
  .group(() => {
    router.get('/publication', [controllers.ZinePublications, 'show'])
    router.post('/publication', [controllers.ZinePublications, 'store']).use(zinePublishThrottle)
    router.delete('/publication', [controllers.ZinePublications, 'destroy']).use(zineWriteThrottle)
  })
  .prefix('/zines/:zine_id')
  .where('zine_id', router.matchers.number())
  .use(middleware.auth())

// Public shareable digital zine reader & assets
router
  .group(() => {
    router.get('/z/:publicId', [controllers.PublishedZines, 'show'])
    router
      .get('/z/:publicId/assets/:sha256', [controllers.PublishedZineAssets, 'show'])
      .where('sha256', SHA256_MATCHER)
    router.get('/z/:publicId/cover', [controllers.PublishedZineCovers, 'show'])
    router.get('/z/:publicId/og.png', [controllers.PublishedZineOgImages])
  })
  .where('publicId', PUBLIC_ID_MATCHER)
  .use(publicZineReadThrottle)

// Billing checkout & customer portal (authenticated)
router
  .group(() => {
    router.post('/checkout', [controllers.BillingCheckouts, 'store'])
    router.post('/portal', [controllers.BillingPortalSessions, 'store'])
  })
  .prefix('/billing')
  .use([middleware.auth(), billingCheckoutThrottle])

// External billing webhooks (CSRF-exempt, signature-verified)
router.post('/webhooks/polar', [controllers.ReceivePolarWebhook]).use(polarWebhookThrottle)

// Read-only administration. Moderation is a separate permission.
router
  .group(() => {
    router.get('/', [controllers.Admin, 'index'])
    router.get('/users', [controllers.AdminUsers, 'index'])
    router.get('/fanzines', [controllers.AdminZines, 'index'])
    router
      .get('/fanzines/:id', [controllers.AdminZines, 'show'])
      .where('id', router.matchers.number())
    router
      .get('/fanzines/:zine_id/assets/:sha256', [controllers.AdminZineAssets, 'show'])
      .where('zine_id', router.matchers.number())
      .where('sha256', SHA256_MATCHER)
    // flow-allow flow-cruddy-controllers: preserve the separately gated admin URL for the same draft font.
    router
      .get('/fanzines/:zine_id/fonts/:sha256', [controllers.ZineDraftFonts, 'show'])
      .as('admin_zine_fonts.show')
      .where('zine_id', router.matchers.number())
      .where('sha256', SHA256_MATCHER)
  })
  .prefix('/admin')
  .use([middleware.auth(), middleware.authorize('admin.access')])

// Admin moderation
router
  .group(() => {
    router.get('/zines', [controllers.AdminZinePublications, 'index'])
    router
      .post('/zines/:id/moderation', [controllers.ZineModerations, 'store'])
      .where('id', router.matchers.number())
  })
  .prefix('/admin')
  .use([middleware.auth(), middleware.authorize('admin.moderateZines')])

router
  .group(() => {
    router.on('/').redirect('home', {}, { status: 301 })
    router.on('/editor').redirect('editor', {}, { status: 301 })
    router.on('/zines').redirect('zines.index', {}, { status: 301 })
    router.on('/templates').redirect('templates', {}, { status: 301 })
    router.on('/plantillas').redirect('templates', {}, { status: 301 })
    router.on('/guide').redirect('guide', {}, { status: 301 })
    router.on('/electric-zine-maker-alternative').redirect('comparison', {}, { status: 301 })
    router.on('/guia').redirect('guide', {}, { status: 301 })
    router.on('/como-hacer-un-fanzine').redirect('guide', {}, { status: 301 })
    router.on('/privacy').redirect('privacy', {}, { status: 301 })
    router.on('/terms').redirect('terms', {}, { status: 301 })
    router.on('/pro').redirect('pro_pages.show', {}, { status: 301 })
    router.on('/support').redirect('support_messages.create', {}, { status: 301 })
    router.on('/soporte').redirect('support_messages.create', {}, { status: 301 })
    router.on('/login').redirect('sessions.create', {}, { status: 301 })
    router.on('/signup').redirect('accounts.create', {}, { status: 301 })
  })
  .prefix('/es')

router.on('/en/how-to-make-a-zine').redirect('localized.guide', { locale: 'en' }, { status: 301 })
router.on('/fr/modeles').redirect('localized.templates', { locale: 'fr' }, { status: 301 })
router
  .on('/fr/comment-faire-un-fanzine')
  .redirect('localized.guide', { locale: 'fr' }, { status: 301 })
router.on('/pt-br/modelos').redirect('localized.templates', { locale: 'pt-br' }, { status: 301 })
router.on('/pt-br/guia').redirect('localized.guide', { locale: 'pt-br' }, { status: 301 })
router
  .on('/pt-br/como-fazer-um-fanzine')
  .redirect('localized.guide', { locale: 'pt-br' }, { status: 301 })
router
  .on('/fr/aide')
  .redirect('localized.support_messages.create', { locale: 'fr' }, { status: 301 })
router
  .on('/pt-br/suporte')
  .redirect('localized.support_messages.create', { locale: 'pt-br' }, { status: 301 })

router
  .group(() => {
    router.on('/').renderInertia('home', {}).as('home')
    router.get('/editor', [controllers.Zines, 'create']).as('editor')
    router.on('/templates').renderInertia('templates', {}).as('templates')
    router.on('/guide').renderInertia('guide', {}).as('guide')
    router.on('/electric-zine-maker-alternative').renderInertia('comparison', {}).as('comparison')
    router.on('/privacy').renderInertia('legal/privacy', {}).as('privacy')
    router.on('/terms').renderInertia('legal/terms', {}).as('terms')
    router.get('/pro', [controllers.ProPages, 'show'])
    router.get('/support', [controllers.SupportMessages, 'create'])
    router.post('/support', [controllers.SupportMessages, 'store']).use(supportMessageThrottle)

    router
      .group(() => {
        router.get('/zines', [controllers.Zines, 'index'])
        router
          .get('/zines/:id/edit', [controllers.Zines, 'edit'])
          .where('id', router.matchers.number())
      })
      .use(middleware.auth())

    router
      .group(() => {
        router.post('/checkout', [controllers.BillingCheckouts, 'store'])
        router.post('/portal', [controllers.BillingPortalSessions, 'store'])
      })
      .prefix('/billing')
      .use([middleware.auth(), billingCheckoutThrottle])

    router
      .group(() => {
        router.get('/login', [controllers.Sessions, 'create'])
        router.get('/signup', [controllers.Accounts, 'create'])
      })
      .use(middleware.guest())

    router.delete('/logout', [controllers.Sessions, 'destroy']).use(middleware.auth())
  })
  .prefix('/:locale')
  .as('localized')
  .where('locale', LOCALE_MATCHER)

import limiter from '@adonisjs/limiter/services/main'

export const supportRecipientLimiter = limiter.use({ requests: 5, duration: '15 minutes' })

export const zineWriteThrottle = limiter.define('zine_write', (ctx) => {
  const user = ctx.auth.user
  if (user) {
    return limiter.allowRequests(60).every('1 minute').usingKey(`zine_write_user_${user.id}`)
  }

  return limiter.allowRequests(20).every('1 minute').usingKey(`zine_write_ip_${ctx.request.ip()}`)
})

export const zineAssetUploadThrottle = limiter.define('zine_asset_upload', (ctx) => {
  const user = ctx.auth.user
  if (user) {
    return limiter
      .allowRequests(120)
      .every('1 minute')
      .usingKey(`zine_asset_upload_user_${user.id}`)
  }

  return limiter
    .allowRequests(10)
    .every('1 minute')
    .usingKey(`zine_asset_upload_ip_${ctx.request.ip()}`)
})

export const zinePublishThrottle = limiter.define('zine_publish', (ctx) => {
  const user = ctx.auth.user
  if (user) {
    return limiter.allowRequests(10).every('1 hour').usingKey(`zine_publish_user_${user.id}`)
  }

  return limiter.allowRequests(5).every('1 hour').usingKey(`zine_publish_ip_${ctx.request.ip()}`)
})

export const publicZineReadThrottle = limiter.define('public_zine_read', (ctx) => {
  return limiter
    .allowRequests(120)
    .every('1 minute')
    .usingKey(`public_zine_read_ip_${ctx.request.ip()}`)
})

export const billingCheckoutThrottle = limiter.define('billing_checkout', (ctx) => {
  const user = ctx.auth.user
  if (user) {
    return limiter.allowRequests(10).every('1 minute').usingKey(`billing_checkout_user_${user.id}`)
  }

  return limiter
    .allowRequests(10)
    .every('1 minute')
    .usingKey(`billing_checkout_ip_${ctx.request.ip()}`)
})

export const polarWebhookThrottle = limiter.define('polar_webhook', (ctx) => {
  return limiter
    .allowRequests(120)
    .every('1 minute')
    .usingKey(`polar_webhook_ip_${ctx.request.ip()}`)
})

export const supportMessageThrottle = limiter.define('support_message', (ctx) => {
  const user = ctx.auth.user
  if (user) {
    return limiter.allowRequests(5).every('15 minutes').usingKey(`support_message_user_${user.id}`)
  }

  return limiter
    .allowRequests(5)
    .every('15 minutes')
    .usingKey(`support_message_ip_${ctx.request.ip()}`)
})

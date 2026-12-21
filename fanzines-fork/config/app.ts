import { isIP } from 'node:net'
import app from '@adonisjs/core/services/app'
import { defineConfig } from '@adonisjs/core/http'
import env from '#start/env'

export const cloudflareConfig = {
  trustHeaders: env.get('TRUST_CLOUDFLARE_HEADERS') ?? false,
}

export const http = defineConfig({
  generateRequestId: true,
  allowMethodSpoofing: false,
  useAsyncLocalStorage: true,

  router: {
    matcher: 'tree',
  },

  redirect: {
    forwardQueryString: true,
  },

  /**
   * Trust reverse-proxy headers (X-Forwarded-Proto, X-Forwarded-For) from
   * local and private Docker networks (e.g., Coolify's Traefik proxy).
   */
  trustProxy: ['loopback', 'linklocal', 'uniquelocal'],

  /**
   * Extract the real visitor IP from Cloudflare's CF-Connecting-IP header when
   * deployed behind Cloudflare + Traefik and TRUST_CLOUDFLARE_HEADERS is enabled.
   */
  getIp(request, originalFn) {
    if (!cloudflareConfig.trustHeaders) {
      return originalFn()
    }

    const cfConnectingIp = request.header('cf-connecting-ip')?.trim()
    if (!cfConnectingIp || isIP(cfConnectingIp) === 0) {
      return originalFn()
    }

    return cfConnectingIp
  },

  cookie: {
    domain: '',
    path: '/',
    maxAge: '2h',
    httpOnly: true,
    secure: app.inProduction,
    sameSite: 'lax',
  },
})

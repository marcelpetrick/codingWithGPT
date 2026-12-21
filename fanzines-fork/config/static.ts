import { defineConfig } from '@adonisjs/static'

const staticServerConfig = defineConfig({
  enabled: true,
  prefixes: [
    '/assets',
    '/images',
    '/icons',
    '/favicon.ico',
    '/favicon.svg',
    '/apple-touch-icon.png',
    '/manifest.webmanifest',
    '/sw.js',
    '/offline.html',
    '/robots.txt',
    '/sitemap.xml',
  ],
  etag: true,
  lastModified: true,
  dotFiles: 'ignore',
  maxAge: '1d',
  headers(filePath) {
    const normalized = filePath.replaceAll('\\', '/')
    if (
      normalized.endsWith('/assets/offline.json') ||
      normalized.endsWith('/assets/offline-messages.js')
    ) {
      return { 'Cache-Control': 'no-store' }
    }
    if (normalized.includes('/assets/')) {
      return { 'Cache-Control': 'public, max-age=31536000, immutable' }
    }
    if (normalized.endsWith('/sw.js')) {
      return {
        'Cache-Control': 'no-cache, must-revalidate',
        'Service-Worker-Allowed': '/',
      }
    }
    if (normalized.endsWith('/manifest.webmanifest')) {
      return {
        'Content-Type': 'application/manifest+json; charset=utf-8',
        'Cache-Control': 'public, max-age=3600',
      }
    }
    if (normalized.endsWith('/offline.html')) {
      return { 'Cache-Control': 'no-cache' }
    }
    if (
      normalized.includes('/images/') ||
      normalized.includes('/icons/') ||
      normalized.endsWith('/apple-touch-icon.png')
    ) {
      return { 'Cache-Control': 'public, max-age=2592000' }
    }
    return {}
  },
})

export default staticServerConfig

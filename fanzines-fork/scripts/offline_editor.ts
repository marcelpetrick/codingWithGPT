// Browser Subresource Integrity requires a base64-encoded SHA-256 digest.
import { hash } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { flatten } from '@poppinss/utils'
import type { Manifest, Plugin } from 'vite'
import { LOCALES } from '../app/values/locales.js'

// Build the guest entry from public resources only. No request, session or Inertia
// response participates, even when the only page visited was a private editor.
export const offlineEditor: Plugin = {
  name: 'fanzines-offline-editor',
  apply: 'build',
  async writeBundle({ dir }) {
    if (this.environment.name !== 'client' || !dir) return
    const manifest: Manifest = JSON.parse(await readFile(join(dir, '.vite/manifest.json'), 'utf8'))
    const app = 'inertia/app.ts'
    const files = new Set<string>()
    const styles = new Set<string>()

    function include(key: string) {
      const chunk = manifest[key]
      if (files.has(chunk.file)) return
      files.add(chunk.file)
      for (const dependency of chunk.imports ?? []) include(dependency)
      for (const css of chunk.css ?? []) styles.add(css)
      for (const asset of chunk.assets ?? []) files.add(asset)
      // The app entry can navigate to every page. Follow only the editor's
      // dynamic imports, including the PDF and canvas renderers.
      if (key === app) return
      for (const dependency of chunk.dynamicImports ?? []) {
        if (!dependency.startsWith('node_modules/posthog-js/')) include(dependency)
      }
    }

    include(app)
    include('inertia/pages/editor.vue')
    const licenses = new Set<string>()
    for (const [key, chunk] of Object.entries(manifest)) {
      if (chunk.isWorker) include(key)
      if (!chunk.file.endsWith('.woff2')) continue
      files.add(chunk.file)
      if (key.startsWith('node_modules/@fontsource'))
        licenses.add(join(dirname(key), '..', 'LICENSE'))
    }

    const notices = await Promise.all([...licenses].map((path) => readFile(path, 'utf8')))
    await writeFile(join(dir, 'font-licenses.txt'), notices.join('\n\n'))

    const fonts = manifest['inertia/css/offline_fonts.css'].file
    styles.add(fonts)

    const translations: Record<string, Record<string, string>> = {}
    for (const { code } of LOCALES) {
      const messages: Record<string, unknown> = {}
      for (const name of [
        'app',
        'auth',
        'billing',
        'editor',
        'editorPage',
        'home',
        'pages',
        'reader',
        'zines',
      ]) {
        messages[name] = JSON.parse(await readFile(`resources/lang/${code}/${name}.json`, 'utf8'))
      }
      translations[code] = flatten(messages)
    }

    // Import the small fallback catalog with the worker so it survives even
    // when the browser evicts all Cache Storage entries.
    const fallback = Object.fromEntries(
      LOCALES.map(({ code, language, isDefault }) => {
        const copy = translations[code]
        return [
          code,
          {
            lang: language,
            title: copy['app.pwa.offlineTitle'],
            body: copy['app.pwa.offlinePage'],
            missing: copy['app.pwa.offlineMissing'],
            retry: copy['app.pwa.offlineRetry'],
            editor: copy['app.pwa.offlineOpen'],
            editorHref: isDefault ? '/editor' : `/${code}/editor`,
          },
        ]
      })
    )
    await writeFile(
      join(dir, 'offline-messages.js'),
      `self.offlineMessages = ${JSON.stringify(fallback)}`
    )

    const resources: Record<string, string> = {}
    for (const file of [...files, ...styles]) {
      resources['/assets/' + file] =
        'sha256-' + hash('sha256', await readFile(join(dir, file)), 'base64')
    }
    for (const folder of ['templates', 'house']) {
      for (const file of await readdir('public/images/' + folder)) {
        if (!file.endsWith('.webp') || /-\d+\.webp$/.test(file)) continue
        const url = `/images/${folder}/${file}`
        resources[url] = 'sha256-' + hash('sha256', await readFile('public' + url), 'base64')
      }
    }

    await writeFile(
      join(dir, 'offline.json'),
      JSON.stringify({
        script: manifest[app].file,
        fonts,
        styles: [...styles],
        resources,
        locales: LOCALES,
        translations,
      })
    )
  },
}

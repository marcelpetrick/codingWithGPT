import { offlineEditor } from './scripts/offline_editor.js'
import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import adonisjs from '@adonisjs/vite/client'
import posthog from '@posthog/rollup-plugin'

export default defineConfig(({ command, mode }) => {
  const fileEnv = loadEnv(mode, process.cwd(), '')
  const env = { ...fileEnv, ...process.env }

  const posthogApiKey = env.POSTHOG_API_KEY?.trim() || ''
  const posthogProjectId = env.POSTHOG_PROJECT_ID?.trim() || ''
  const posthogHost = env.POSTHOG_HOST?.trim() || undefined
  const releaseVersion =
    env.APP_VERSION?.trim() || env.SOURCE_COMMIT?.trim() || env.GIT_SHA?.trim() || undefined
  const uploadSourcemaps =
    command === 'build' && mode !== 'test' && Boolean(posthogApiKey && posthogProjectId)

  return {
    plugins: [
      offlineEditor,
      vue({
        template: {
          transformAssetUrls: {
            includeAbsolute: false,
          },
        },
      }),
      adonisjs({
        entryPoints: ['inertia/app.ts', 'inertia/css/offline_fonts.css'],
        serverEntryPoints: ['inertia/ssr.ts'],
        reload: ['resources/views/**/*.edge'],
      }),
      ...(uploadSourcemaps
        ? [
            posthog({
              personalApiKey: posthogApiKey,
              projectId: posthogProjectId,
              host: posthogHost,
              sourcemaps: {
                enabled: true,
                releaseName: 'fanzines',
                ...(releaseVersion ? { releaseVersion } : {}),
                deleteAfterUpload: true,
              },
            }),
          ]
        : []),
    ],

    resolve: {
      alias: {
        '~/': `${import.meta.dirname}/inertia/`,
        '@generated': `${import.meta.dirname}/.adonisjs/client/`,
      },
    },

    environments: {
      client: {
        build: {
          ...(uploadSourcemaps ? { sourcemap: 'hidden' as const } : {}),
          rolldownOptions: {
            output: {
              codeSplitting: {
                groups: [
                  {
                    name: 'vendor',
                    // Keep initial third-party dependencies (Vue, Inertia, Tuyau) in a stable
                    // cacheable chunk without pulling in lazy editor/PDF/analytics libraries.
                    test: /node_modules/,
                    tags: ['$initial'],
                    priority: 20,
                  },
                  {
                    name: 'app-runtime',
                    // Keep JS-only bootstrap helpers out of app.ts and site-shell so neither entry
                    // imports the other's CSS and @adonisjs/vite never emits duplicate stylesheet tags.
                    test: /inertia[\\/](?:client\.ts|composables[\\/](?:use_pwa|use_zine_analytics)\.ts|utils[\\/]zine_analytics_client\.ts)/,
                    priority: 15,
                  },
                  {
                    name: 'site-shell',
                    // Consolidate shared layout and navigation chrome into one cached chunk
                    // instead of emitting many tiny render-blocking stylesheets.
                    test: /inertia[\\/](?:layouts[\\/]fanzines\.vue|components[\\/](?:site_header|site_footer|locale_switch|localized_link|seo_head|pwa_install_modal)\.vue|components[\\/]ui[\\/](?:modal|dropdown_menu|icon|client_only)\.vue|components[\\/]zine[\\/]zine_toaster\.vue)/,
                    priority: 10,
                  },
                ],
              },
            },
          },
        },
      },
    },

    optimizeDeps: {
      // Preserve the module-relative URL of HarfBuzz's WebAssembly binary.
      exclude: ['harfbuzzjs'],
      include: [
        'vue-konva',
        'vue-konva/core',
        'jspdf',
        'libheif-js/libheif-wasm/libheif-bundle.mjs',
        'konva',
        'konva/lib/Group',
        'konva/lib/Layer',
        'konva/lib/Stage',
        'konva/lib/Shape',
        'konva/lib/shapes/Image',
        'konva/lib/shapes/Rect',
        'konva/lib/shapes/Text',
        'konva/lib/shapes/Transformer',
      ],
    },

    server: {
      watch: {
        ignored: ['**/storage/**', '**/tmp/**'],
      },
    },
  }
})

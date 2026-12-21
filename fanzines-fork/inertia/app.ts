import './css/fanzines.css'
import { client, formatPageTitle } from '~/client'
import { createInertiaApp, router } from '@inertiajs/vue3'
import { TuyauProvider } from '@adonisjs/inertia/vue'
import { createApp, createSSRApp, type DefineComponent, h } from 'vue'
import { resolvePageComponent } from '@adonisjs/inertia/helpers'
import {
  initZineAnalytics,
  captureZineException,
  syncZineAnalyticsUser,
} from '~/utils/zine_analytics_client'
import { installEditorHistoryGuard } from '~/composables/use_cloud_navigation'
import { installDraftSession } from '~/utils/draft_session'
import { initPwa } from '~/composables/use_pwa'

initPwa()
if (typeof window !== 'undefined') installEditorHistoryGuard()

createInertiaApp({
  title: formatPageTitle,
  resolve: (name) => {
    return resolvePageComponent(
      `./pages/${name}.vue`,
      import.meta.glob<DefineComponent>('./pages/**/*.vue')
    )
  },
  setup({ el, App, props, plugin }) {
    installDraftSession(props.initialPage.props.user?.id)
    const initialPath = window.location.pathname
    let currentLocale = props.initialPage.props.locale
    let currentComponent = props.initialPage.component

    // Sync before PostHog observes history changes, including same-URL logouts
    // that skip navigate. History entries can contain stale account data.
    router.on('beforeUpdate', ({ detail }) => {
      const { user } = detail.page.props
      syncZineAnalyticsUser(user ? String(user.id) : null)
    })

    router.on('navigate', (event) => {
      const pageProps = event.detail.page.props
      // Edge renders structured data only on full loads. Don't retain a previous page's offers or FAQs.
      if (window.location.pathname !== initialPath) {
        document.getElementById('fanzines-jsonld')?.remove()
        document.getElementById('fanzines-graph-jsonld')?.remove()
      }
      currentLocale = pageProps.locale
      currentComponent = event.detail.page.component
      const active = pageProps.locales?.find((item) => item.code === currentLocale)
      if (!active) {
        return
      }

      document.documentElement.lang = active.language
    })

    const initialUserId = props.initialPage.props.user
      ? String(props.initialPage.props.user.id)
      : null
    initZineAnalytics({
      ...props.initialPage.props.posthog,
      initialUserId,
    })

    const createVueApp = props.serverRendered ? createSSRApp : createApp
    const vueApp = createVueApp({
      render: () => h(TuyauProvider, { client }, { default: () => h(App, props) }),
    })

    const existingErrorHandler = vueApp.config.errorHandler
    vueApp.config.errorHandler = (error, instance, info) => {
      captureZineException(error, {
        surface: 'client',
        page_component: currentComponent,
        error_source: 'vue_error_handler',
        vue_info: info,
        locale: currentLocale,
      })
      if (existingErrorHandler) {
        existingErrorHandler(error, instance, info)
      } else {
        console.error(error)
      }
    }

    vueApp.use(plugin).mount(el)
  },
  progress: {
    color: '#d25a36',
  },
})

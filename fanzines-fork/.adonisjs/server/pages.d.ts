import '@adonisjs/inertia/types'

import type { VNodeProps, AllowedComponentProps, ComponentInstance } from 'vue'

type ExtractProps<T> = Omit<
  ComponentInstance<T>['$props'],
  keyof VNodeProps | keyof AllowedComponentProps
>

declare module '@adonisjs/inertia/types' {
  export interface InertiaPages {
    'admin/catalog/index': ExtractProps<(typeof import('../../inertia/pages/admin/catalog/index.vue'))['default']>
    'admin/catalog/show': ExtractProps<(typeof import('../../inertia/pages/admin/catalog/show.vue'))['default']>
    'admin/index': ExtractProps<(typeof import('../../inertia/pages/admin/index.vue'))['default']>
    'admin/users/index': ExtractProps<(typeof import('../../inertia/pages/admin/users/index.vue'))['default']>
    'admin/zines/index': ExtractProps<(typeof import('../../inertia/pages/admin/zines/index.vue'))['default']>
    'auth/login': ExtractProps<(typeof import('../../inertia/pages/auth/login.vue'))['default']>
    'auth/signup': ExtractProps<(typeof import('../../inertia/pages/auth/signup.vue'))['default']>
    'comparison': ExtractProps<(typeof import('../../inertia/pages/comparison.vue'))['default']>
    'editor': ExtractProps<(typeof import('../../inertia/pages/editor.vue'))['default']>
    'errors/not_found': ExtractProps<(typeof import('../../inertia/pages/errors/not_found.vue'))['default']>
    'errors/server_error': ExtractProps<(typeof import('../../inertia/pages/errors/server_error.vue'))['default']>
    'guide': ExtractProps<(typeof import('../../inertia/pages/guide.vue'))['default']>
    'home': ExtractProps<(typeof import('../../inertia/pages/home.vue'))['default']>
    'legal/privacy': ExtractProps<(typeof import('../../inertia/pages/legal/privacy.vue'))['default']>
    'legal/terms': ExtractProps<(typeof import('../../inertia/pages/legal/terms.vue'))['default']>
    'pro': ExtractProps<(typeof import('../../inertia/pages/pro.vue'))['default']>
    'support': ExtractProps<(typeof import('../../inertia/pages/support.vue'))['default']>
    'templates': ExtractProps<(typeof import('../../inertia/pages/templates.vue'))['default']>
    'zines/index': ExtractProps<(typeof import('../../inertia/pages/zines/index.vue'))['default']>
    'zines/show': ExtractProps<(typeof import('../../inertia/pages/zines/show.vue'))['default']>
  }
}

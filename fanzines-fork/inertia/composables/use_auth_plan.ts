import { computed } from 'vue'
import { usePage } from '@inertiajs/vue3'

export function useAuthPlan() {
  const page = usePage()

  return computed(() => {
    if (page.component !== 'auth/login' && page.component !== 'auth/signup') return undefined

    const query = page.url.slice(page.url.indexOf('?') + 1)
    const plans = new URLSearchParams(query).getAll('plan')
    if (plans.length !== 1) return undefined

    const plan = plans[0]
    return plan === 'annual' || plan === 'once' ? { plan } : undefined
  })
}

import { ref } from 'vue'
import { useRouter } from '@adonisjs/inertia/vue'
import { useLocalizedRoute } from '~/composables/use_localized_route'

export function useBillingPortal() {
  const router = useRouter()
  const { localizedVisit } = useLocalizedRoute()
  const openingPortal = ref(false)

  function openBillingPortal() {
    if (openingPortal.value) return
    openingPortal.value = true
    router.post(
      localizedVisit('billing_portal_sessions.store'),
      {},
      {
        preserveScroll: true,
        onFinish: () => {
          openingPortal.value = false
        },
      }
    )
  }

  return { openingPortal, openBillingPortal }
}

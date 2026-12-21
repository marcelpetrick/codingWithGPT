import { usePage } from '@inertiajs/vue3'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

// Fresh responses omit recovery after the release-wide cutoff. Also expire any
// notices left open in a live tab or restored from browser history.
export function useBrowserDraftDeadline() {
  const page = usePage()
  const expired = ref(false)
  let timer: number | undefined

  function checkDeadline() {
    window.clearTimeout(timer)
    const remaining = (page.props.browserDraftDeadline?.raw ?? 0) - Date.now()
    expired.value = remaining <= 0
    if (expired.value) return
    // A 30-day timeout exceeds the browser's signed 32-bit timer limit.
    timer = window.setTimeout(checkDeadline, Math.min(2_147_483_647, remaining))
  }

  onMounted(() => {
    if (!page.props.browserDraftDeadline) return
    checkDeadline()
    window.addEventListener('pageshow', checkDeadline)
    document.addEventListener('visibilitychange', checkDeadline)
  })

  onBeforeUnmount(() => {
    window.clearTimeout(timer)
    window.removeEventListener('pageshow', checkDeadline)
    document.removeEventListener('visibilitychange', checkDeadline)
  })

  return computed(() => (expired.value ? null : page.props.browserDraftDeadline))
}

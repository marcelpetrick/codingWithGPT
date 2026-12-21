<script setup lang="ts">
import { onMounted, onUnmounted, watch } from 'vue'
import { router, usePage } from '@inertiajs/vue3'
import { checkingPrivateTab, privateTabLocked, verifyPrivateTab } from '~/utils/draft_session'
import LocalizedLink from '~/components/localized_link.vue'
import PwaInstallModal from '~/components/pwa_install_modal.vue'
import ZineToaster from '~/components/zine/zine_toaster.vue'
import { useI18n } from '~/composables/use_i18n'
import { usePwa } from '~/composables/use_pwa'
import { useZineStore } from '~/composables/use_zine_store'
import { useZineToast } from '~/composables/use_zine_toast'
import { clearPendingCloudDraft } from '~/utils/cloud_handoff_idb'

const page = usePage()
const { t } = useI18n()
const { add, remove } = useZineToast()
const { resetSession } = useZineStore()
const { isOffline, hasUpdate, applyUpdate } = usePwa()

let stopFlashWatcher: (() => void) | undefined
let stopOfflineWatcher: (() => void) | undefined
let stopUpdateWatcher: (() => void) | undefined
let stopUserWatcher: (() => void) | undefined
let stopNetworkErrorListener: (() => void) | undefined
let offlineToastId: number | null = null
let updateToastId: number | null = null

onMounted(() => {
  stopFlashWatcher = watch(
    () => page.flash,
    (flash) => {
      if (flash?.error) {
        add({ title: flash.error, color: 'error' })
      }

      if (flash?.success) {
        add({ title: flash.success })
      }
    },
    { immediate: true }
  )

  stopOfflineWatcher = watch(isOffline, (offline) => {
    if (!offline) {
      if (offlineToastId !== null) {
        remove(offlineToastId)
        offlineToastId = null
      }
      return
    }

    const item = add({
      title: t('app.pwa.offlineTitle'),
      description: t('app.pwa.offlineDescription'),
      duration: 6000,
      onDismiss: () => {
        offlineToastId = null
      },
    })
    offlineToastId = item.id
  })

  stopUpdateWatcher = watch(
    hasUpdate,
    (available) => {
      if (!available) {
        if (updateToastId !== null) {
          remove(updateToastId)
          updateToastId = null
        }
        return
      }

      if (updateToastId !== null) {
        return
      }

      const item = add({
        title: t('app.pwa.updateTitle'),
        description: t('app.pwa.updateDescription'),
        duration: 0,
        actions: [
          {
            label: t('app.pwa.updateAction'),
            icon: 'i-lucide-refresh-cw',
            onClick: applyUpdate,
          },
        ],
        onDismiss: () => {
          updateToastId = null
        },
      })
      updateToastId = item.id
    },
    { immediate: true }
  )

  stopUserWatcher = watch(
    () => page.props.user?.id ?? null,
    (nextUserId, previousUserId) => {
      if (previousUserId === null || nextUserId === previousUserId) {
        return
      }

      resetSession()
      void clearPendingCloudDraft()
    }
  )

  stopNetworkErrorListener = router.on('networkError', (event) => {
    if (!isOffline.value) {
      return
    }

    event.preventDefault()
    add({
      title: t('app.pwa.offlineNavigation'),
      color: 'error',
    })
  })
})

onUnmounted(() => {
  stopFlashWatcher?.()
  stopOfflineWatcher?.()
  stopUpdateWatcher?.()
  stopUserWatcher?.()
  stopNetworkErrorListener?.()
})
</script>

<template>
  <slot />
  <PwaInstallModal />
  <ZineToaster />
  <Teleport v-if="privateTabLocked" to="body">
    <main class="private-tab">
      <h1>{{ t('zines.recovery.locked') }}</h1>
      <p>{{ t('zines.recovery.unlock') }}</p>
      <LocalizedLink to="login" target="_blank" rel="noopener">{{
        t('auth.nav.login')
      }}</LocalizedLink>
      <button type="button" :disabled="checkingPrivateTab" @click="verifyPrivateTab()">
        {{ t('zines.recovery.retry') }}
      </button>
    </main>
  </Teleport>
</template>

<style>
html[data-private-locked] body > :not(.private-tab) {
  display: none !important;
}

.private-tab {
  max-width: 32rem;
  margin: 15vh auto;
  padding: 24px;
  line-height: 1.5;
}
.private-tab a {
  text-decoration: underline;
}
.private-tab button {
  margin: 16px;
  padding: 8px 16px;
  cursor: pointer;
}
</style>

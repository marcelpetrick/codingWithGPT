<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { usePage } from '@inertiajs/vue3'
import { useI18n } from '~/composables/use_i18n'
import { useZineStore } from '~/composables/use_zine_store'
import { useZineToast } from '~/composables/use_zine_toast'
import { draftOwner, privateTabLocked, verifyPrivateTab } from '~/utils/draft_session'
import { canRecoverBrowserDraft, hasLocalDraft, readLocalDraft } from '~/utils/local_draft_idb'
import type { ZineSnapshot } from '~/types/zine'

const emit = defineEmits<{ recover: [snapshot: ZineSnapshot] }>()
const page = usePage()
const deadline = page.props.browserDraftDeadline
const userId = page.props.user?.id
const owner = draftOwner(userId)
const { t } = useI18n()
const toast = useZineToast()
const { revokeSnapshotObjectUrls } = useZineStore()
const available = ref(false)
const opening = ref(false)
let disposed = false

function eligible() {
  return (
    !disposed &&
    deadline &&
    canRecoverBrowserDraft(owner, deadline.raw) &&
    userId === page.props.user?.id &&
    !privateTabLocked.value
  )
}

onMounted(async () => {
  if (!deadline || !eligible()) return
  try {
    available.value = (await hasLocalDraft(owner, deadline.raw)) && Boolean(eligible())
  } catch {
    // A missing database or blocked browser storage must not block editing.
  }
})

onBeforeUnmount(() => {
  disposed = true
})

async function recover() {
  if (!deadline || !eligible() || opening.value) return
  opening.value = true
  let snapshot: ZineSnapshot | undefined
  try {
    if (userId) {
      const session = await verifyPrivateTab()
      if (session?.userId !== userId) throw new Error('Unverified owner')
    }
    if (!eligible()) return
    snapshot = await readLocalDraft(owner, deadline.raw)
    if (!snapshot) throw new Error('Draft unavailable')
    if (!eligible()) return
    emit('recover', snapshot)
  } catch {
    if (!disposed) toast.add({ color: 'error', title: t('zines.local.failed') })
  } finally {
    if (snapshot) revokeSnapshotObjectUrls(snapshot)
    opening.value = false
  }
}
</script>

<template>
  <aside v-if="available && deadline" class="browser-recovery">
    <span>{{ t('zines.local.deadline', { date: deadline.formatted }) }}</span>
    <button class="ed-btn-outline" type="button" :disabled="opening" @click="recover">
      {{ t('zines.local.recover') }}
    </button>
  </aside>
</template>

<style scoped>
.browser-recovery {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 4px 12px;
  padding: 6px 12px;
  border-bottom: 1px solid var(--mc-line);
  background: var(--mc-surface);
  color: var(--mc-ink);
  text-align: center;
  font-size: 13px;
}
</style>

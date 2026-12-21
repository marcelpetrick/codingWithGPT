import type { Remix } from '~/utils/remix'
import { draftTransaction } from '~/utils/draft_transaction'

const DB_NAME = 'fanzines-cloud-handoff'
const MANUAL_RETRY = 'fanzines-cloud-retry'
const HANDOFF_TTL_MS = 2 * 60 * 60 * 1000

export type EditorIntent = 'save' | 'publish'
export type PendingCloudDraftStatus = 'pending' | 'signing-in' | 'uploading' | 'failed'
export type PendingCloudDraftFailure = {
  quota: 'images' | null
  canUpgrade: boolean
  asCopy: boolean
  accountChanged?: boolean
  imageFailure?: boolean
  fontFailure?: boolean
}

export type PendingCloudDraft = {
  key?: string
  bytes: Uint8Array<ArrayBuffer>
  intent: EditorIntent | Remix['intent']
  savedAt: number
  userId?: number
  status?: PendingCloudDraftStatus
  // Older sign-in attempts can carry a rejection from the retired count limit.
  failedSave?: PendingCloudDraftFailure | { quota: 'drafts' }
  legacy?: boolean
}

function tabKey() {
  return sessionStorage.getItem(DB_NAME) ?? sessionStorage.getItem(MANUAL_RETRY)
}

function forgetTabKey(key: string) {
  for (const slot of [DB_NAME, MANUAL_RETRY]) {
    if (sessionStorage.getItem(slot) === key) sessionStorage.removeItem(slot)
  }
}

function expired(record: PendingCloudDraft) {
  return !Number.isFinite(record.savedAt) || Date.now() - record.savedAt >= HANDOFF_TTL_MS
}

export async function savePendingCloudDraft(
  bytes: Uint8Array<ArrayBuffer>,
  intent: EditorIntent
): Promise<string> {
  // Only the tab that initiated this redirect should consume its handoff.
  // flow-allow cryptography.md: the browser needs a random tab key before it can contact the server.
  const key = crypto.randomUUID()
  const previous = tabKey()
  const savedAt = Date.now()
  await draftTransaction(DB_NAME, 'readwrite', (store) => {
    const cursor = store.openCursor()
    cursor.onsuccess = () => {
      const row = cursor.result
      if (!row) return
      if (expired(row.value)) row.delete()
      row.continue()
    }
    store.add({ bytes, intent, savedAt, status: 'signing-in' }, key)
    return () => undefined
  })
  try {
    sessionStorage.setItem(DB_NAME, key)
  } catch (error) {
    await deleteSnapshot(key)
    throw error
  }
  if (previous) {
    forgetTabKey(previous)
    void deleteSnapshot(previous).catch(() => {})
  }
  return key
}

export async function loadHandoffAndClaimRemix(
  recoveryDeadline: number,
  userId?: number,
  signIn?: { key?: string }
): Promise<PendingCloudDraft | 'expired' | null> {
  // Current Google attempts always have a tab pointer. Only the old fixed
  // slot needs a probe, and no new login can use it to initiate an upload.
  const key = tabKey() ?? 'pending'
  const isLegacy = key === 'pending'
  if (isLegacy && Date.now() >= recoveryDeadline) return null
  if (signIn?.key && signIn.key !== key) return null
  return draftTransaction(DB_NAME, isLegacy ? 'readonly' : 'readwrite', (store) => {
    if (isLegacy && Date.now() >= recoveryDeadline) return () => null
    let pending: PendingCloudDraft | 'expired' | null = null
    let claimedRemix = false
    const request = store.get(key)
    request.onsuccess = () => {
      const value = request.result as PendingCloudDraft | undefined
      if (!value || !(value.bytes instanceof Uint8Array) || expired(value)) {
        // The next sign-in also sweeps expired records, including the fixed slot.
        if (value && !isLegacy) store.delete(key)
        if (!isLegacy && tabKey() === key) {
          forgetTabKey(key)
          pending = 'expired'
        }
        return
      }
      if (isLegacy && Date.now() >= recoveryDeadline) return
      if (value.userId !== undefined && value.userId !== userId) return
      if (value.intent === 'remix' || value.intent === 'owner_remix') {
        if (signIn || Date.now() >= recoveryDeadline) return
        // Claim tab-keyed Remixes in the same transaction as the read. The
        // older fixed key still follows the download-only recovery path.
        if (!isLegacy) {
          store.delete(key)
          claimedRemix = true
        }
      }
      pending = { ...value, key: isLegacy ? undefined : key, legacy: isLegacy }
      if (sessionStorage.getItem(MANUAL_RETRY) === key) pending.status = 'failed'
    }
    return () => {
      if (claimedRemix) forgetTabKey(key)
      return pending
    }
  })
}

export async function updatePendingCloudDraft(
  key: string,
  patch: { userId: number; status: 'uploading' | 'failed'; failedSave?: PendingCloudDraftFailure }
): Promise<boolean> {
  try {
    if (tabKey() !== key) return false
    return await draftTransaction(DB_NAME, 'readwrite', (store) => {
      let updated = false
      const request = store.get(key)
      request.onsuccess = () => {
        const value = request.result as PendingCloudDraft | undefined
        if (!value || tabKey() !== key) return
        if (expired(value)) {
          store.delete(key)
          forgetTabKey(key)
          return
        }
        if (
          patch.status === 'uploading' ? value.userId !== undefined : value.userId !== patch.userId
        )
          return
        store.put({ ...value, ...patch }, key)
        updated = true
      }
      return () => updated
    })
  } catch {
    // If IndexedDB cannot record the rejection, move just the opaque pointer
    // to the manual retry slot so reload cannot replay an 'uploading' record.
    if (patch.status === 'failed' && sessionStorage.getItem(DB_NAME) === key) {
      sessionStorage.removeItem(DB_NAME)
      sessionStorage.setItem(MANUAL_RETRY, key)
    }
    return false
  }
}

async function deleteSnapshot(key: string) {
  await draftTransaction(DB_NAME, 'readwrite', (store) => {
    const request = store.delete(key)
    return () => request.result
  })
}

export async function clearPendingCloudDraft(legacy = false, expectedKey?: string): Promise<void> {
  try {
    const key = legacy ? 'pending' : tabKey()
    if (!key) return
    if (!legacy && expectedKey && key !== expectedKey) return
    if (!legacy) forgetTabKey(key)
    await deleteSnapshot(key)
  } catch {
    // Storage can be disabled. Never block logout or a completed cloud save.
  }
}

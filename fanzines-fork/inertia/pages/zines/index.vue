<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, useTemplateRef } from 'vue'
import { Head, router as inertiaRouter, usePage } from '@inertiajs/vue3'
import { Form, Link, useRouter } from '@adonisjs/inertia/vue'
import type { Data } from '@generated/data'
import type { Paginated } from '~/types'
import FanzinesLayout from '~/layouts/fanzines.vue'
import SiteHeader from '~/components/site_header.vue'
import SiteFooter from '~/components/site_footer.vue'
import LocalizedLink from '~/components/localized_link.vue'
import DropdownMenu, { type DropdownItem } from '~/components/ui/dropdown_menu.vue'
import QuotaMeter from '~/components/zine/quota_meter.vue'
import LifetimeUpgradeTerms from '~/components/lifetime_upgrade_terms.vue'
import Icon from '~/components/ui/icon.vue'
import Modal from '~/components/ui/modal.vue'
import { useBillingPortal } from '~/composables/use_billing_portal'
import { useZineAnalytics } from '~/composables/use_zine_analytics'
import { useI18n } from '~/composables/use_i18n'
import { useZineToast } from '~/composables/use_zine_toast'

defineOptions({ layout: FanzinesLayout })

const props = defineProps<{
  zines: Paginated<Data.Zine.Variants['forLibrary']>
  plan: Data.UserPlan
  lifetimeUpgrade: { notice: string | null; price: string } | null
  quota: Data.LibraryQuota
}>()

const { t, locale } = useI18n()
const router = useRouter()
const { openingPortal: isOpeningPortal, openBillingPortal } = useBillingPortal()
const { trackZineEvent } = useZineAnalytics('zines')
const toast = useZineToast()

// A server-rendered image can fail before Vue attaches its error listener.
function retryCover(image: unknown, fallback: string | null) {
  if (!fallback || !(image instanceof HTMLImageElement) || !image.complete || image.naturalWidth)
    return
  if (image.getAttribute('src') !== fallback) image.src = fallback
}

const page = usePage()
const checkout = new URL(page.url, import.meta.url).searchParams.get('checkout')
const checkoutReturn = ref(
  checkout === 'success' || checkout === 'lifetime-upgrade' ? checkout : null
)
const isLifetimeUpgrade = computed(() => checkoutReturn.value === 'lifetime-upgrade')
// The return URL identifies the checkout. Only a synced entitlement confirms access.
const checkoutConfirmed = computed(
  () => props.plan.isPro && (!isLifetimeUpgrade.value || props.plan.billingKind === 'lifetime')
)
const checkoutTitle = computed(() => {
  if (isLifetimeUpgrade.value) {
    const status = checkoutConfirmed.value ? 'active' : 'pending'
    const price = props.lifetimeUpgrade?.price
    if (!price) return t(`billing.upgrade.${status}WithoutPrice`)
    return t(`billing.upgrade.${status}`, { price })
  }
  return t(
    checkoutConfirmed.value ? 'billing.checkout.activeTitle' : 'billing.checkout.pendingTitle'
  )
})
const showCheckoutBilling = computed(() => isLifetimeUpgrade.value && props.plan.canManageBilling)
const planAccount = useTemplateRef('planAccount')
const isRefreshingPlan = ref(false)
const checkoutRetryTimers: Array<ReturnType<typeof setTimeout>> = []

function clearCheckoutRetryTimers() {
  while (checkoutRetryTimers.length > 0) {
    const timer = checkoutRetryTimers.pop()
    if (timer !== undefined) {
      clearTimeout(timer)
    }
  }
}

function refreshCheckoutPlan() {
  if (isRefreshingPlan.value) return
  isRefreshingPlan.value = true
  inertiaRouter.reload({
    only: ['plan'],
    onFinish: () => {
      isRefreshingPlan.value = false
    },
  })
}

function scheduleCheckoutPlanSync() {
  clearCheckoutRetryTimers()

  if (!checkoutConfirmed.value) {
    refreshCheckoutPlan()
    for (const delayMs of [2000, 4000, 6000]) {
      checkoutRetryTimers.push(
        setTimeout(() => {
          if (!checkoutReturn.value || checkoutConfirmed.value) {
            clearCheckoutRetryTimers()
            return
          }
          refreshCheckoutPlan()
        }, delayMs)
      )
    }
    return
  }

  if (props.plan.billingKind === 'annual') {
    checkoutRetryTimers.push(
      setTimeout(() => {
        if (!checkoutReturn.value || props.plan.billingKind === 'lifetime') {
          return
        }
        refreshCheckoutPlan()
      }, 2000)
    )
  }
}

function dismissCheckoutBanner() {
  checkoutReturn.value = null
  clearCheckoutRetryTimers()
  planAccount.value?.focus()
}

let stopCheckoutListener: (() => void) | undefined

onMounted(() => {
  if (!checkoutReturn.value) {
    return
  }

  const url = new URL(window.location.href)
  url.searchParams.delete('checkout')
  if (isLifetimeUpgrade.value) url.searchParams.delete('upgradeId')
  const cleanUrl = `${url.pathname}${url.search}${url.hash}`
  // After external checkout, Inertia restores encrypted history asynchronously.
  // Wait for that navigation to finish so it cannot overwrite the clean URL.
  stopCheckoutListener = inertiaRouter.on('navigate', () => {
    stopCheckoutListener?.()
    inertiaRouter.replace({
      url: cleanUrl,
      preserveState: true,
      preserveScroll: true,
      onFinish: scheduleCheckoutPlanSync,
    })
  })
})

onUnmounted(() => {
  stopCheckoutListener?.()
  clearCheckoutRetryTimers()
})

const renameTarget = ref<Data.Zine | null>(null)
const renameTitle = ref('')
const deleteTarget = ref<Data.Zine | null>(null)

const isRenameOpen = computed({
  get: () => renameTarget.value !== null,
  set: (value) => {
    if (!value) renameTarget.value = null
  },
})

const isDeleteOpen = computed({
  get: () => deleteTarget.value !== null,
  set: (value) => {
    if (!value) deleteTarget.value = null
  },
})

const planBadgeLabel = computed(() => {
  if (props.plan.isPro && props.plan.billingKind === 'lifetime') {
    return t('billing.plans.proLifetime')
  }
  if (props.plan.isPro && props.plan.billingKind === 'annual') {
    return t('billing.plans.proAnnual')
  }
  if (props.plan.isPro) {
    return t('billing.plans.pro')
  }
  return t('billing.plans.free')
})

const planPeriodText = computed(() => {
  if (!props.plan.isPro || !props.plan.currentPeriodEnd) {
    return null
  }
  if (props.plan.cancelAtPeriodEnd || props.plan.status === 'canceled') {
    return t('billing.status.cancelsOn', { date: props.plan.currentPeriodEnd.formatted })
  }
  return t('billing.status.renewsOn', { date: props.plan.currentPeriodEnd.formatted })
})

function openRename(zine: Data.Zine) {
  renameTarget.value = zine
  renameTitle.value = zine.title
}

function openDelete(zine: Data.Zine) {
  deleteTarget.value = zine
}

const duplicates = ref(
  new Map<number, { handoffKey: string; expectedVersion: number; saving: boolean }>()
)

// Only the attempt identifier and version survive a reload. A copy can land
// on a different library page while its confirmation is still in flight.
const libraryOwner = page.props.user?.id
const duplicateSlot = (id: number) => `duplicate:${libraryOwner}:${id}`

function persistDuplicate(id: number) {
  const attempt = duplicates.value.get(id)
  try {
    if (!attempt) return sessionStorage.removeItem(duplicateSlot(id))
    sessionStorage.setItem(duplicateSlot(id), `${attempt.expectedVersion}:${attempt.handoffKey}`)
  } catch {
    // Keep retries available in memory when the browser blocks storage.
  }
}

onMounted(() => {
  try {
    for (const { id } of props.zines.data) {
      const saved = sessionStorage.getItem(duplicateSlot(id))
      if (!saved || !/^[1-9]\d*:[0-9a-f-]{36}$/i.test(saved)) continue
      const [version, handoffKey] = saved.split(':')
      duplicates.value.set(id, { handoffKey, expectedVersion: Number(version), saving: false })
    }
  } catch {
    // Storage can be blocked. Retries still work on the current page.
  }
})

function duplicateZine(zine: Data.Zine) {
  const pending = duplicates.value.get(zine.id)
  if (pending?.saving) return
  // flow-allow cryptography.md: the browser needs the attempt ID before sending the request.
  const handoffKey = pending?.handoffKey ?? crypto.randomUUID()
  const expectedVersion = pending?.expectedVersion ?? zine.version
  duplicates.value.set(zine.id, { handoffKey, expectedVersion, saving: true })
  persistDuplicate(zine.id)

  function unconfirmed() {
    toast.add({
      color: 'error',
      title: t('zines.errors.duplicateFailed', { title: zine.title || t('zines.untitled') }),
    })
    return false
  }

  router.post(
    { route: 'zine_duplicates.store', routeParams: { id: zine.id } },
    { locale: locale.value, handoffKey, expectedVersion },
    {
      preserveScroll: true,
      onNetworkError: unconfirmed,
      onHttpException: unconfirmed,
      onSuccess({ flash }) {
        const latest = props.zines.data.find(({ id }) => id === zine.id)
        if (!flash.success && (!flash.error || latest?.version === expectedVersion)) return
        duplicates.value.delete(zine.id)
        persistDuplicate(zine.id)
      },
      onFinish() {
        const attempt = duplicates.value.get(zine.id)
        if (!attempt) return
        attempt.saving = false
      },
    }
  )
}

async function copyShareLink(shareUrl: string, zineId: number) {
  try {
    await navigator.clipboard.writeText(shareUrl)
    trackZineEvent('zine_share_link_copied', { zine_id: zineId })
    toast.add({ title: t('zines.share.linkCopied') })
  } catch {
    toast.add({ color: 'error', title: t('zines.share.copyFailed') })
  }
}

function cardMenuItems(zine: Data.Zine): DropdownItem[] {
  const items: DropdownItem[] = [
    {
      label: t('zines.actions.rename'),
      icon: 'i-lucide-pencil',
      onSelect: () => openRename(zine),
    },
    {
      label: t('zines.actions.duplicate'),
      icon: 'i-lucide-copy',
      disabled: duplicates.value.has(zine.id),
      onSelect: () => duplicateZine(zine),
    },
  ]

  if (zine.publication?.isPubliclyReadable) {
    items.push({
      label: t('zines.actions.copyLink'),
      icon: 'i-lucide-link-2',
      onSelect: () => void copyShareLink(zine.publication!.shareUrl, zine.id),
    })
  }

  items.push({
    label: t('zines.actions.delete'),
    icon: 'i-lucide-trash-2',
    onSelect: () => openDelete(zine),
  })

  return items
}

function publicationBadge(zine: Data.Zine): { label: string; kind: string } {
  const pub = zine.publication
  if (!pub) {
    return { label: t('zines.status.draft'), kind: 'draft' }
  }
  if (pub.isTakenDown) {
    return { label: t('zines.status.takenDown'), kind: 'danger' }
  }
  if (!pub.isPubliclyReadable) {
    return { label: t('zines.status.unpublished'), kind: 'draft' }
  }
  if (zine.hasUnpublishedChanges) {
    return { label: t('zines.status.unpublishedChanges'), kind: 'warn' }
  }
  return { label: t('zines.status.shared'), kind: 'live' }
}
</script>

<template>
  <Head :title="t('zines.page.headTitle')">
    <meta name="robots" content="noindex, nofollow" />
  </Head>

  <div class="zines-page">
    <SiteHeader active="zines" />

    <main class="zines-main">
      <div class="zines-header">
        <h1 class="zines-title">{{ t('zines.page.title') }}</h1>
        <LocalizedLink
          to="editor"
          :qs="quota.usedZines.raw ? { draft: 'new', source: 'library' } : { draft: 'new' }"
          class="zines-cta"
        >
          <Icon name="i-lucide-plus" aria-hidden="true" />
          <span>{{ t('zines.actions.newFanzine') }}</span>
        </LocalizedLink>
      </div>

      <div class="zines-summary" data-testid="zines-plan-summary">
        <div class="quota-indicators">
          <span class="fanzine-count"
            >{{ t('zines.quota.fanzines') }} ({{ quota.usedZines.formatted }})</span
          >
          <QuotaMeter :has-fonts="quota.hasFonts" :used="quota.usedBytes" :max="plan.maxBytes" />
        </div>

        <aside
          ref="planAccount"
          tabindex="-1"
          class="plan-account"
          :aria-label="t('zines.quota.account')"
        >
          <div class="plan-info">
            <span
              class="plan-badge"
              :class="{ 'is-pro': plan.isPro }"
              data-testid="zines-plan-badge"
            >
              {{ planBadgeLabel }}
            </span>
            <span v-if="planPeriodText" class="plan-period" data-testid="zines-plan-period">
              {{ planPeriodText }}
            </span>
          </div>
          <LocalizedLink
            v-if="!plan.isPro && !checkoutReturn"
            to="pro"
            class="plan-link"
            data-testid="zines-upgrade-link"
            @click="trackZineEvent('upgrade_clicked', { source: 'library' })"
          >
            {{ t('billing.actions.upgradeToPro') }}
          </LocalizedLink>
          <button
            v-if="plan.canManageBilling && !isLifetimeUpgrade"
            type="button"
            class="plan-link"
            :disabled="isOpeningPortal"
            data-testid="zines-manage-billing-btn"
            @click="openBillingPortal"
          >
            {{ t('billing.actions.manageBilling') }}
          </button>
          <LocalizedLink
            v-if="plan.isPro && plan.billingKind === 'annual' && !isLifetimeUpgrade"
            to="pro"
            class="plan-link"
            data-testid="zines-lifetime-link"
          >
            {{ t('billing.actions.lifetimeShort') }}
          </LocalizedLink>
        </aside>
      </div>

      <div class="storage-guide">
        <p v-if="quota.transitioning">{{ t('zines.quota.transition') }}</p>
        <p v-if="quota.pending">
          {{ t('zines.quota.pending', { size: quota.pending.formatted }) }}
        </p>
        <p v-if="quota.usedBytes.raw >= plan.maxBytes.raw">
          {{ t('zines.quota.atCapacity') }}
        </p>
        <details>
          <summary>{{ t('zines.quota.explainer') }}</summary>
          <p>{{ t('zines.quota.counting') }}</p>
          <p>{{ t('zines.quota.migration') }}</p>
        </details>
      </div>

      <section
        v-if="checkoutReturn"
        class="checkout-banner"
        :class="{ 'is-active': checkoutConfirmed }"
        data-testid="checkout-return-banner"
      >
        <div class="checkout-banner-content" role="status">
          <Icon
            :name="checkoutConfirmed ? 'i-lucide-circle-check' : 'i-lucide-loader-circle'"
            class="checkout-banner-icon"
            :class="{ 'is-spinning': !checkoutConfirmed && isRefreshingPlan }"
            aria-hidden="true"
          />
          <div>
            <p id="checkout-title" class="checkout-banner-title">{{ checkoutTitle }}</p>
            <LifetimeUpgradeTerms
              v-if="isLifetimeUpgrade"
              :plan="plan"
              :annual-at-checkout="lifetimeUpgrade?.notice"
              class="checkout-banner-desc"
            />
            <p v-else class="checkout-banner-desc">
              {{
                checkoutConfirmed
                  ? t('billing.checkout.activeDescription')
                  : t('billing.checkout.pendingDescription')
              }}
            </p>
          </div>
        </div>
        <button
          type="button"
          class="checkout-dismiss-btn"
          :aria-label="t('zines.actions.close')"
          aria-describedby="checkout-title"
          @click="dismissCheckoutBanner"
        >
          <Icon name="i-lucide-x" aria-hidden="true" />
        </button>
        <div v-if="!checkoutConfirmed || showCheckoutBilling" class="checkout-banner-actions">
          <button
            v-if="!checkoutConfirmed"
            type="button"
            class="zines-secondary"
            :disabled="isRefreshingPlan"
            @click="refreshCheckoutPlan"
          >
            <Icon name="i-lucide-refresh-cw" aria-hidden="true" />
            <span>{{ t('billing.actions.refreshStatus') }}</span>
          </button>
          <button
            v-if="showCheckoutBilling"
            type="button"
            class="plan-link"
            :disabled="isOpeningPortal"
            @click="openBillingPortal"
          >
            {{ t('billing.actions.manageBilling') }}
          </button>
        </div>
      </section>

      <section v-if="zines.data.length === 0" class="zines-empty" data-testid="zines-empty">
        <div class="zines-empty-icon" aria-hidden="true">
          <Icon name="i-lucide-book-open" />
        </div>
        <h2>{{ t('zines.empty.title') }}</h2>
        <p>{{ t('zines.empty.description') }}</p>
        <LocalizedLink to="templates" class="zines-secondary">
          <Icon name="i-lucide-layout-template" aria-hidden="true" />
          <span>{{ t('zines.actions.browseTemplates') }}</span>
        </LocalizedLink>
      </section>

      <section v-else class="zines-grid" data-testid="zines-grid">
        <article
          v-for="zine in zines.data"
          :key="zine.id"
          class="zine-card"
          :data-testid="`zine-card-${zine.id}`"
        >
          <LocalizedLink to="zineEdit" :zine-id="zine.id" class="zine-cover-link">
            <img
              v-if="zine.coverUrl"
              :ref="(image) => retryCover(image, zine.coverUrl)"
              :src="zine.signedCoverUrl ?? zine.coverUrl"
              :alt="zine.title || t('zines.untitled')"
              class="zine-cover-img"
              loading="lazy"
              @error="retryCover($event.currentTarget, zine.coverUrl)"
            />
            <div v-else class="zine-cover-placeholder">
              <Icon name="i-lucide-file-text" aria-hidden="true" />
              <span>{{ zine.title || t('zines.untitled') }}</span>
            </div>
          </LocalizedLink>

          <div class="zine-card-body">
            <div class="zine-card-head">
              <h2 class="zine-card-title">
                <LocalizedLink to="zineEdit" :zine-id="zine.id">
                  {{ zine.title || t('zines.untitled') }}
                </LocalizedLink>
              </h2>

              <DropdownMenu :items="cardMenuItems(zine)" side="bottom">
                <button
                  type="button"
                  class="zine-menu-btn"
                  :aria-label="t('zines.actions.more')"
                  :data-testid="`zine-menu-${zine.id}`"
                >
                  <Icon name="i-lucide-more-vertical" aria-hidden="true" />
                </button>
              </DropdownMenu>
            </div>

            <div class="zine-card-meta">
              <span class="status-badge" :class="`is-${publicationBadge(zine).kind}`">
                {{ publicationBadge(zine).label }}
              </span>
              <span class="zine-pages-count">
                {{ t('zines.card.pages', { filled: zine.filledPageCount, total: 8 }) }}
              </span>
            </div>

            <p
              v-if="zine.publication?.isTakenDown && zine.publication.moderationReason"
              class="zine-takedown-note"
            >
              {{ zine.publication.moderationReason }}
            </p>

            <p class="image-usage">
              {{
                quota.projects[zine.id]
                  ? t('zines.quota.images', { size: quota.projects[zine.id].usedBytes.formatted })
                  : t('zines.quota.noImages')
              }}
            </p>

            <button
              v-if="duplicates.has(zine.id)"
              type="button"
              class="zines-secondary"
              :disabled="duplicates.get(zine.id)?.saving"
              @click="duplicateZine(zine)"
            >
              {{
                t(
                  duplicates.get(zine.id)?.saving
                    ? 'zines.saveStatus.saving'
                    : 'zines.actions.retryCopy'
                )
              }}
            </button>

            <div class="zine-card-foot">
              <span class="zine-updated">{{ zine.updatedAt.formatted }}</span>
              <Link
                v-if="zine.publication?.isPubliclyReadable"
                route="published_zines.show"
                :params="{ publicId: zine.publication.publicId }"
                class="zine-reader-link"
              >
                <span>{{ t('zines.actions.viewLink') }}</span>
                <Icon name="i-lucide-external-link" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </article>
      </section>

      <nav
        v-if="zines.metadata.lastPage > 1"
        class="zines-pagination"
        :aria-label="t('zines.pagination.label')"
      >
        <LocalizedLink
          v-if="zines.metadata.currentPage > 1"
          to="zines"
          :qs="{ page: zines.metadata.currentPage - 1 }"
          class="zines-secondary"
        >
          {{ t('zines.pagination.previous') }}
        </LocalizedLink>
        <span class="zines-page-indicator">
          {{
            t('zines.pagination.indicator', {
              current: zines.metadata.currentPage,
              total: zines.metadata.lastPage,
            })
          }}
        </span>
        <LocalizedLink
          v-if="zines.metadata.currentPage < zines.metadata.lastPage"
          to="zines"
          :qs="{ page: zines.metadata.currentPage + 1 }"
          class="zines-secondary"
        >
          {{ t('zines.pagination.next') }}
        </LocalizedLink>
      </nav>
    </main>

    <SiteFooter />

    <Modal
      v-model:open="isRenameOpen"
      :title="t('zines.renameModal.title')"
      overlay-class="zines-modal-overlay"
      content-class="zines-modal-card"
    >
      <Form
        v-if="renameTarget"
        v-slot="{ processing, errors }"
        route="zines.update"
        :params="{ id: renameTarget.id }"
        method="patch"
        :options="{ preserveScroll: true }"
        @success="renameTarget = null"
      >
        <input type="hidden" name="uiLocale" :value="locale" />
        <h3 class="modal-heading">{{ t('zines.renameModal.title') }}</h3>
        <label for="rename-zine-title" class="modal-label">{{
          t('zines.renameModal.label')
        }}</label>
        <input
          id="rename-zine-title"
          v-model="renameTitle"
          name="title"
          type="text"
          maxlength="200"
          class="modal-input"
          required
        />
        <p v-if="errors.title" role="alert" class="modal-error">{{ errors.title }}</p>

        <div class="modal-actions">
          <button type="button" class="zines-secondary" @click="renameTarget = null">
            {{ t('zines.actions.cancel') }}
          </button>
          <button type="submit" class="zines-cta" :disabled="processing">
            {{ t('zines.actions.saveName') }}
          </button>
        </div>
      </Form>
    </Modal>

    <Modal
      v-model:open="isDeleteOpen"
      :title="t('zines.deleteModal.title')"
      overlay-class="zines-modal-overlay"
      content-class="zines-modal-card"
    >
      <Form
        v-if="deleteTarget"
        v-slot="{ processing }"
        route="zines.destroy"
        :params="{ id: deleteTarget.id }"
        method="delete"
        :options="{ preserveScroll: true }"
        @success="deleteTarget = null"
      >
        <input type="hidden" name="locale" :value="locale" />
        <h3 class="modal-heading">{{ t('zines.deleteModal.title') }}</h3>
        <p class="modal-body">
          {{
            t('zines.deleteModal.description', {
              title: deleteTarget.title || t('zines.untitled'),
            })
          }}
        </p>
        <p v-if="quota.projects[deleteTarget.id]" class="image-usage">
          {{
            t('zines.quota.reclaimable', {
              size: quota.projects[deleteTarget.id].reclaimable.formatted,
            })
          }}
        </p>
        <div class="modal-actions">
          <button type="button" class="zines-secondary" @click="deleteTarget = null">
            {{ t('zines.actions.cancel') }}
          </button>
          <button type="submit" class="zines-danger" :disabled="processing">
            {{ t('zines.actions.confirmDelete') }}
          </button>
        </div>
      </Form>
    </Modal>
  </div>
</template>

<style scoped>
.zines-page {
  display: flex;
  min-height: 100dvh;
  flex-direction: column;
  background: var(--mc-bg);
  color: var(--mc-ink);
}

.zines-main {
  width: 100%;
  max-width: 1280px;
  flex: 1;
  margin-inline: auto;
  padding: 40px 48px 72px;
}

.zines-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.zines-title {
  margin: 0;
  font-family: var(--mc-font-display);
  font-size: clamp(1.9rem, 3.4vw, 2.5rem);
  font-weight: 700;
  letter-spacing: -0.025em;
  line-height: 1.08;
}

.zines-summary {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px 32px;
  padding-block: 20px;
  border-bottom: 1px solid var(--mc-line);
}

.quota-indicators {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 24px;
  width: min(100%, 440px);
}

.fanzine-count {
  font-size: 13px;
  font-weight: 600;
}

.storage-guide {
  margin-top: 12px;
  color: var(--mc-muted);
  font-size: 13px;
  line-height: 1.5;
}

.storage-guide summary {
  cursor: pointer;
  width: fit-content;
  font-weight: 600;
  color: var(--mc-ink);
}

.storage-guide details[open] {
  max-width: 75ch;
}

.storage-guide p,
.image-usage {
  margin: 0;
}

.image-usage {
  font-size: 13px;
  line-height: 1.4;
  color: var(--mc-mat);
  font-weight: 600;
}

.plan-account,
.plan-info {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 16px;
}

.plan-info {
  gap: 6px 10px;
}

.plan-badge {
  display: inline-flex;
  align-items: center;
  padding: 2px 7px;
  border-radius: 999px;
  background: var(--mc-bg);
  border: 1px solid var(--mc-line);
  color: var(--mc-ink);
  font-family: var(--mc-font-mono);
  font-size: 10.5px;
  font-weight: 600;
  letter-spacing: 0.03em;
  text-transform: uppercase;
}

.plan-badge.is-pro {
  border-color: var(--mc-mat);
  background: var(--mc-mat);
  color: var(--mc-mat-text);
}

.plan-period {
  color: var(--mc-muted);
  font-family: var(--mc-font-mono);
  font-size: 11px;
}

.plan-link {
  padding: 8px 0;
  border: 0;
  background: transparent;
  color: var(--mc-mat);
  font-size: 12px;
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 2px;
  cursor: pointer;
  transition: color 140ms ease;
}

.plan-link:hover:not(:disabled) {
  color: var(--mc-accent);
}

.plan-link:disabled {
  opacity: 0.6;
  cursor: progress;
}

.checkout-banner {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: start;
  gap: 8px 12px;
  margin-top: 20px;
  padding: 14px 16px;
  border: 1px solid var(--mc-line);
  border-left: 3px solid var(--mc-accent);
  border-radius: 6px;
  background: var(--mc-surface);
}

.checkout-banner.is-active {
  border-left-color: var(--mc-mat);
  background: #eef7f3;
}

.checkout-banner-content {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.checkout-banner-icon {
  flex: none;
  width: 18px;
  height: 18px;
  margin-top: 2px;
  color: var(--mc-mat);
}

.checkout-banner-icon.is-spinning {
  animation: zines-spin 1s linear infinite;
}

@keyframes zines-spin {
  to {
    transform: rotate(360deg);
  }
}

.checkout-banner-title {
  margin: 0;
  text-wrap: balance;
  color: var(--mc-ink);
  font-size: 14px;
  font-weight: 600;
}

.checkout-banner-desc {
  max-width: 72ch;
  text-wrap: pretty;
  margin: 6px 0 0;
  color: var(--mc-mat);
  font-size: 13px;
  line-height: 1.45;
}

.checkout-banner-actions {
  grid-column: 1 / -1;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 16px;
  padding-left: 28px;
}

.checkout-banner-actions button {
  min-height: 44px;
  font-size: 13px;
}

.checkout-dismiss-btn {
  display: grid;
  width: 44px;
  height: 44px;
  margin: -10px -12px 0 0;
  place-items: center;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--mc-muted);
  cursor: pointer;
}

.checkout-dismiss-btn:hover {
  background: rgb(21 23 22 / 6%);
  color: var(--mc-ink);
}

.checkout-dismiss-btn .iconify {
  width: 16px;
  height: 16px;
}

.zines-cta,
.zines-secondary,
.zines-danger {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 10px 16px;
  border-radius: 4px;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.2;
  cursor: pointer;
  transition:
    background 150ms ease,
    border-color 150ms ease;
}

.zines-cta {
  border: 1px solid var(--mc-ink);
  background: var(--mc-ink);
  color: #ffffff;
}

.zines-cta:hover {
  background: var(--mc-mat);
  border-color: var(--mc-mat);
}

.zines-secondary {
  border: 1px solid var(--mc-line);
  background: var(--mc-bg);
  color: var(--mc-ink);
}

.zines-secondary:hover {
  border-color: var(--mc-ink);
}

.zines-danger {
  border: 1px solid #b42318;
  background: #b42318;
  color: #ffffff;
}

.zines-danger:hover {
  background: #912018;
}

.zines-cta .iconify,
.zines-secondary .iconify {
  width: 16px;
  height: 16px;
}

.zines-empty {
  display: flex;
  max-width: 480px;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  margin: 64px auto;
  padding: 40px 28px;
  border: 1px dashed var(--mc-line);
  border-radius: 8px;
  background: var(--mc-surface);
  text-align: center;
}

.zines-empty-icon {
  display: grid;
  width: 48px;
  height: 48px;
  place-items: center;
  border-radius: 8px;
  background: var(--mc-mat);
  color: var(--mc-mat-text);
}

.zines-empty-icon .iconify {
  width: 24px;
  height: 24px;
}

.zines-empty h2 {
  font-family: var(--mc-font-display);
  font-size: 22px;
}

.zines-empty p {
  color: var(--mc-muted);
  font-size: 15px;
  line-height: 1.5;
}

.zines-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(236px, 1fr));
  gap: 24px;
  margin-top: 28px;
}

.zine-card {
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid var(--mc-line);
  border-radius: 6px;
  background: var(--mc-bg);
  transition:
    border-color 160ms ease,
    box-shadow 160ms ease;
}

.zine-card:hover {
  border-color: var(--mc-ink);
  box-shadow: 0 10px 24px rgb(21 23 22 / 7%);
}

.zine-cover-link {
  display: block;
  aspect-ratio: 525 / 742;
  background: var(--mc-mat);
  padding: 14px;
}

.zine-cover-img,
.zine-cover-placeholder {
  width: 100%;
  height: 100%;
  border-radius: 2px;
  box-shadow: 0 8px 20px rgb(7 18 15 / 35%);
}

.zine-cover-img {
  object-fit: cover;
  background: #ffffff;
}

.zine-cover-placeholder {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 18px;
  background: #ffffff;
  color: var(--mc-muted);
  text-align: center;
  overflow-wrap: anywhere;
  font-size: 13px;
}

.zine-cover-placeholder .iconify {
  width: 24px;
  height: 24px;
}

.zine-card-body {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
}

.zine-card-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

.zine-card-title {
  margin: 0;
  font-family: var(--mc-font-display);
  font-size: 16px;
  font-weight: 700;
  line-height: 1.25;
  overflow-wrap: anywhere;
}

.zine-menu-btn {
  display: grid;
  flex: none;
  width: 28px;
  height: 28px;
  place-items: center;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--mc-muted);
  cursor: pointer;
}

.zine-menu-btn:hover {
  background: var(--mc-surface);
  color: var(--mc-ink);
}

.zine-menu-btn .iconify {
  width: 16px;
  height: 16px;
}

.zine-card-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.status-badge {
  display: inline-flex;
  align-items: center;
  padding: 2px 7px;
  border-radius: 999px;
  font-family: var(--mc-font-mono);
  font-size: 11px;
  font-weight: 600;
}

.status-badge.is-draft {
  background: var(--mc-surface);
  color: var(--mc-muted);
}

.status-badge.is-live {
  background: #e3f4ec;
  color: #165c42;
}

.status-badge.is-warn {
  background: #fff2e8;
  color: #b54708;
}

.status-badge.is-danger {
  background: #fef3f2;
  color: #b42318;
}

.zine-pages-count {
  color: var(--mc-muted);
  font-family: var(--mc-font-mono);
  font-size: 11.5px;
}

.zine-takedown-note {
  margin: 0;
  padding: 6px 8px;
  border-radius: 4px;
  background: #fef3f2;
  color: #b42318;
  font-size: 12px;
  line-height: 1.4;
}

.zine-card-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: auto;
  padding-top: 8px;
  border-top: 1px solid var(--mc-line);
  font-size: 12px;
  color: var(--mc-muted);
}

.zine-reader-link {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--mc-mat);
  font-weight: 600;
}

.zine-reader-link:hover {
  color: var(--mc-accent);
}

.zine-reader-link .iconify {
  width: 13px;
  height: 13px;
}

.zines-pagination {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 14px;
  margin-top: 36px;
}

.zines-page-indicator {
  color: var(--mc-muted);
  font-family: var(--mc-font-mono);
  font-size: 13px;
}

.modal-heading {
  margin: 0 0 12px;
  font-family: var(--mc-font-display);
  font-size: 20px;
  font-weight: 700;
}

.modal-label {
  display: block;
  margin-bottom: 6px;
  font-size: 13px;
  font-weight: 600;
}

.modal-input {
  width: 100%;
  padding: 10px 12px;
  border: 1px solid var(--mc-line);
  border-radius: 4px;
  font-size: 15px;
}

.modal-input:focus {
  border-color: var(--mc-ink);
  outline: none;
}

.modal-body {
  margin: 0 0 16px;
  color: var(--mc-muted);
  font-size: 14px;
  line-height: 1.5;
}

.modal-error {
  margin: 6px 0 0;
  color: #b42318;
  font-size: 13px;
}

.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 18px;
}

@media (max-width: 760px) {
  .zines-main {
    padding: 20px 16px 48px;
  }

  .zines-summary {
    gap: 8px;
    padding-block: 16px 8px;
  }

  .quota-indicators {
    width: 100%;
    gap: 16px;
  }

  .plan-account {
    width: 100%;
    justify-content: space-between;
    min-height: 44px;
    row-gap: 0;
  }

  .plan-link {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    font-size: 13px;
  }

  .zines-grid {
    margin-top: 16px;
    gap: 16px;
  }

  .zines-empty {
    margin-block: 24px;
    padding: 24px 16px;
  }
}

@media (max-width: 520px) {
  .zines-title {
    font-size: clamp(1.3rem, 6.5vw, 1.625rem);
  }

  .zines-header .zines-cta {
    min-height: 44px;
    gap: 6px;
    padding-inline: 10px;
    font-size: 13px;
  }

  .zine-card {
    flex-direction: row;
  }

  .zine-cover-link {
    flex: none;
    width: min(30%, 104px);
    align-self: flex-start;
    padding: 6px;
  }

  .zine-cover-placeholder {
    padding: 4px;
    font-size: 11px;
  }

  .zine-cover-placeholder span {
    display: -webkit-box;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
  }

  .zine-card-body {
    min-width: 0;
    padding: 10px 12px;
    gap: 6px;
  }

  .zine-menu-btn {
    width: 44px;
    height: 44px;
    margin: -8px -8px -8px 0;
  }

  .zine-card-foot {
    flex-wrap: wrap;
  }
}
</style>

<style>
.zines-modal-overlay {
  background: rgb(11 10 9 / 55%);
}

.zines-modal-card {
  width: min(440px, 100%);
  padding: 24px;
  border: 1px solid var(--mc-line);
  border-radius: 8px;
  background: var(--mc-bg);
  color: var(--mc-ink);
  box-shadow: 0 24px 56px rgb(8 20 16 / 32%);
}
</style>

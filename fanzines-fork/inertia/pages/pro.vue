<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, useTemplateRef } from 'vue'
import { router as inertia, usePage } from '@inertiajs/vue3'
import { useRouter } from '@adonisjs/inertia/vue'
import type { Data } from '@generated/data'
import { client } from '~/client'
import FanzinesLayout from '~/layouts/fanzines.vue'
import SeoHead from '~/components/seo_head.vue'
import SiteHeader from '~/components/site_header.vue'
import SiteFooter from '~/components/site_footer.vue'
import LocalizedLink from '~/components/localized_link.vue'
import LifetimeUpgradeTerms from '~/components/lifetime_upgrade_terms.vue'
import Icon from '~/components/ui/icon.vue'
import { useZineAnalytics } from '~/composables/use_zine_analytics'
import { useI18n } from '~/composables/use_i18n'
import { useLocalizedRoute } from '~/composables/use_localized_route'

defineOptions({ layout: FanzinesLayout })

const props = defineProps<{
  plan: Data.UserPlan | null
  prices: Data.ProPricing
}>()

const COMPARISON_ROWS = ['zines', 'storage', 'reader'] as const
const PROMISE_POINTS = ['editable', 'online', 'portable'] as const
const FAQ_KEYS = [
  'freeEnough',
  'afterCancel',
  'upgradeLifetime',
  'unbrandedReader',
  'openSource',
] as const

const { t } = useI18n()
const { localizedVisit } = useLocalizedRoute()
const router = useRouter()
const { trackZineEvent } = useZineAnalytics('pro')

const isSignedIn = computed(() => props.plan !== null)
const isPro = computed(() => props.plan?.isPro === true)
const isProAnnual = computed(() => isPro.value && props.plan?.billingKind === 'annual')
const isProLifetime = computed(() => isPro.value && props.plan?.billingKind === 'lifetime')
const isLapsed = computed(
  () => props.plan !== null && !isPro.value && props.plan.status === 'expired'
)
const canManageBilling = computed(() => props.plan?.canManageBilling === true)
const annualStatus = computed(() => {
  const plan = props.plan
  if (!isProAnnual.value || !plan?.currentPeriodEnd) return null

  return t(
    plan.cancelAtPeriodEnd || plan.status === 'canceled'
      ? 'billing.status.cancelsOn'
      : 'billing.status.renewsOn',
    { date: plan.currentPeriodEnd.formatted }
  )
})
const pendingAction = ref<'annual' | 'once' | 'portal' | null>(null)
const page = usePage()
const selectedPlan = computed(() =>
  isSignedIn.value && !isPro.value ? page.flash?.selectedProPlan : undefined
)
const annualCard = useTemplateRef('annualCard')
const onceCard = useTemplateRef('onceCard')
let stopFlash: (() => void) | undefined

onMounted(() => {
  trackZineEvent('pro_page_viewed', { is_pro: isPro.value, selected_plan: selectedPlan.value })
  if (!selectedPlan.value) return

  // Inertia restores scroll after mount and before emitting the initial flash.
  stopFlash = inertia.on('flash', () => {
    if (!selectedPlan.value) return
    const card = selectedPlan.value === 'annual' ? annualCard.value : onceCard.value
    card?.focus({ preventScroll: true })
    card?.scrollIntoView({ block: 'center' })
  })
})
onUnmounted(() => stopFlash?.())

function startCheckout(plan: 'annual' | 'once') {
  if (pendingAction.value !== null) return
  trackZineEvent('pro_plan_selected', { plan })
  pendingAction.value = plan
  router.post(
    localizedVisit('billing_checkouts.store'),
    { plan, expectedPrice: props.prices[plan].raw },
    {
      preserveScroll: true,
      onFinish: () => {
        pendingAction.value = null
      },
    }
  )
}

function openBillingPortal() {
  if (pendingAction.value !== null) return
  pendingAction.value = 'portal'
  router.post(
    localizedVisit('billing_portal_sessions.store'),
    {},
    {
      preserveScroll: true,
      onFinish: () => {
        pendingAction.value = null
      },
    }
  )
}

const upgradeLabel = computed(() =>
  t('billing.actions.upgradeToLifetime', { price: props.prices.once.formatted })
)
</script>

<template>
  <SeoHead
    route="pro_pages.show"
    :title="t('pro.seo.title')"
    :social-title="`${t('pro.seo.title')} | Fanzines`"
    :description="t('pro.seo.description')"
    :social-description="t('pro.seo.socialDescription')"
    :image-alt="t('pro.seo.imageAlt')"
  >
    <link rel="alternate" type="text/markdown" :href="client.urlFor('show_pricing')" />
  </SeoHead>

  <div class="pro-page">
    <SiteHeader active="pro" />

    <main>
      <section class="pro-hero" aria-labelledby="pro-title">
        <div
          v-if="isPro || isLapsed"
          class="band-inner pro-status-banner"
          data-testid="pro-status-banner"
        >
          <div class="pro-hero-copy">
            <p class="pro-eyebrow">{{ t('pro.hero.eyebrow') }}</p>
            <h1 id="pro-title" class="pro-title">
              <template v-if="isProLifetime">{{ t('pro.statusBanner.activeLifetime') }}</template>
              <template v-else-if="isProAnnual">{{ t('pro.statusBanner.activeAnnual') }}</template>
              <template v-else-if="isPro">{{ t('billing.plans.pro') }}</template>
              <template v-else>{{ t('pro.statusBanner.lapsedTitle') }}</template>
            </h1>
            <template v-if="isProAnnual">
              <p v-if="annualStatus" class="pro-lede">{{ annualStatus }}</p>
              <p v-if="canManageBilling" class="pro-status-body">
                {{ t('pro.tiers.annual.billingDetails') }}
              </p>
            </template>
            <p v-else-if="isProLifetime" class="pro-lede">
              {{ t('pro.statusBanner.activeLifetimeBody') }}
            </p>
            <p v-else-if="isPro" class="pro-lede">{{ t('pro.statusBanner.activeManualBody') }}</p>
            <p v-else class="pro-lede">{{ t('pro.statusBanner.lapsedBody') }}</p>
          </div>
          <button
            v-if="canManageBilling"
            type="button"
            class="btn btn-on-mat"
            :disabled="pendingAction !== null"
            data-testid="pro-manage-billing-btn"
            @click="openBillingPortal"
          >
            <span>{{ t('billing.actions.manageBilling') }}</span>
            <Icon class="btn-icon" name="i-lucide-external-link" aria-hidden="true" />
          </button>
        </div>
        <div v-else class="band-inner">
          <div class="pro-hero-copy">
            <p class="pro-eyebrow">{{ t('pro.hero.eyebrow') }}</p>
            <h1 id="pro-title" class="pro-title">{{ t('pro.hero.title') }}</h1>
            <p class="pro-lede">{{ t('pro.hero.lede') }}</p>
          </div>
        </div>
      </section>

      <section class="pro-plans-band">
        <div class="band-inner">
          <div v-if="!isProLifetime" class="plans-grid" :class="{ 'is-upgrade': isPro }">
            <article v-if="!isPro" class="plan-card" data-testid="plan-card-free">
              <div class="plan-card-top">
                <h2 class="plan-name">{{ t('pro.tiers.free.name') }}</h2>
                <p class="plan-price">
                  <span class="plan-price-amount">{{ props.prices.free }}</span>
                  <span class="plan-price-period">{{ t('pro.tiers.free.period') }}</span>
                </p>
              </div>

              <div class="plan-card-foot">
                <LocalizedLink v-if="!isSignedIn" to="editor" class="btn btn-outline-ink btn-full">
                  <span>{{ t('pro.tiers.free.ctaGuest') }}</span>
                  <Icon class="btn-icon" name="i-lucide-arrow-right" aria-hidden="true" />
                </LocalizedLink>
                <p v-else class="plan-current-pill">
                  {{ t('pro.tiers.free.ctaCurrent') }}
                </p>
              </div>
            </article>

            <article
              v-if="!isPro"
              ref="annualCard"
              class="plan-card"
              :aria-current="selectedPlan === 'annual' || undefined"
              :tabindex="selectedPlan === 'annual' ? -1 : undefined"
              data-testid="plan-card-annual"
            >
              <div class="plan-card-top">
                <h2 class="plan-name">
                  {{ t('pro.tiers.annual.name') }}
                  <span v-if="selectedPlan === 'annual'" class="plan-selected">
                    {{ t('pro.selected') }}
                  </span>
                </h2>
                <p class="plan-price">
                  <span class="plan-price-amount">{{ props.prices.annual.formatted }}</span>
                  <span class="plan-price-period">{{ t('pro.tiers.annual.period') }}</span>
                </p>
              </div>

              <div class="plan-card-foot">
                <LocalizedLink
                  v-if="!isSignedIn"
                  to="signup"
                  :qs="{ plan: 'annual' }"
                  class="btn btn-ink btn-full"
                  @click="trackZineEvent('pro_plan_selected', { plan: 'annual' })"
                >
                  <span>{{ t('pro.tiers.annual.ctaGuest') }}</span>
                  <Icon class="btn-icon" name="i-lucide-arrow-right" aria-hidden="true" />
                </LocalizedLink>

                <button
                  v-else
                  type="button"
                  class="btn btn-ink btn-full"
                  :disabled="pendingAction !== null"
                  data-testid="pro-checkout-annual-btn"
                  @click="startCheckout('annual')"
                >
                  <span>{{
                    pendingAction === 'annual'
                      ? t('pro.tiers.annual.ctaProcessing')
                      : t(selectedPlan === 'annual' ? 'pro.checkout' : 'pro.tiers.annual.ctaStart')
                  }}</span>
                  <Icon class="btn-icon" name="i-lucide-arrow-right" aria-hidden="true" />
                </button>
              </div>
            </article>

            <article
              ref="onceCard"
              class="plan-card is-featured"
              :aria-current="selectedPlan === 'once' || undefined"
              :tabindex="selectedPlan === 'once' ? -1 : undefined"
              data-testid="plan-card-once"
            >
              <div class="plan-card-top">
                <h2 class="plan-name">
                  {{ t('pro.tiers.once.name') }}
                  <span v-if="selectedPlan === 'once'" class="plan-selected">
                    {{ t('pro.selected') }}
                  </span>
                </h2>
                <p class="plan-price">
                  <span class="plan-price-amount">{{ props.prices.once.formatted }}</span>
                  <span class="plan-price-period">{{ t('pro.tiers.once.period') }}</span>
                </p>
              </div>

              <div class="plan-card-foot">
                <LifetimeUpgradeTerms
                  v-if="isProAnnual && plan"
                  id="upgrade-terms"
                  :plan="plan"
                  class="upgrade-terms"
                />

                <LocalizedLink
                  v-if="!isSignedIn"
                  to="signup"
                  :qs="{ plan: 'once' }"
                  class="btn btn-accent btn-full"
                  @click="trackZineEvent('pro_plan_selected', { plan: 'once' })"
                >
                  <span>{{ t('pro.tiers.once.ctaGuest') }}</span>
                  <Icon class="btn-icon" name="i-lucide-arrow-right" aria-hidden="true" />
                </LocalizedLink>

                <button
                  v-else
                  :aria-describedby="isProAnnual ? 'upgrade-terms' : undefined"
                  type="button"
                  class="btn btn-accent btn-full"
                  :disabled="pendingAction !== null"
                  data-testid="pro-checkout-once-btn"
                  @click="startCheckout('once')"
                >
                  <span>{{
                    pendingAction === 'once'
                      ? t('pro.tiers.once.ctaProcessing')
                      : isProAnnual
                        ? upgradeLabel
                        : t(selectedPlan === 'once' ? 'pro.checkout' : 'pro.tiers.once.ctaStart')
                  }}</span>
                  <Icon class="btn-icon" name="i-lucide-arrow-right" aria-hidden="true" />
                </button>
              </div>
            </article>
          </div>

          <table class="plan-comparison" aria-labelledby="comparison-title">
            <thead>
              <tr>
                <th id="comparison-title" scope="col">{{ t('pro.comparison.title') }}</th>
                <th scope="col">{{ t('pro.tiers.free.name') }}</th>
                <th scope="col">{{ t('pro.comparison.pro') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="key in COMPARISON_ROWS" :key="key">
                <th scope="row">{{ t(`pro.comparison.${key}.label`) }}</th>
                <td>{{ t(`pro.comparison.${key}.free`) }}</td>
                <td>{{ t(`pro.comparison.${key}.pro`) }}</td>
              </tr>
            </tbody>
          </table>
          <p class="plan-note">{{ t('pro.comparison.note') }}</p>
        </div>
      </section>

      <section class="pro-promise-band" aria-labelledby="pro-promise-title">
        <div class="band-inner">
          <div class="promise-head">
            <p class="section-eyebrow">{{ t('pro.promise.eyebrow') }}</p>
            <h2 id="pro-promise-title" class="section-title">{{ t('pro.promise.title') }}</h2>
            <p class="section-lede">{{ t('pro.promise.body') }}</p>
          </div>

          <div class="promise-grid">
            <article v-for="(key, index) in PROMISE_POINTS" :key="key" class="promise-card">
              <span class="promise-num" aria-hidden="true">{{
                String(index + 1).padStart(2, '0')
              }}</span>
              <h3 class="promise-card-title">{{ t(`pro.promise.points.${key}.title`) }}</h3>
              <p class="promise-card-body">{{ t(`pro.promise.points.${key}.body`) }}</p>
            </article>
          </div>
        </div>
      </section>

      <section class="pro-faq-band" aria-labelledby="pro-faq-title">
        <div class="band-inner faq-grid">
          <div class="faq-intro">
            <h2 id="pro-faq-title" class="section-title">{{ t('pro.faq.title') }}</h2>
            <p class="faq-support">
              <span>{{ t('pro.faq.supportPrompt') }}</span>
              <LocalizedLink
                to="support"
                :qs="{ topic: 'billing', from: 'pro' }"
                class="faq-support-link"
              >
                {{ t('pro.faq.supportLink') }}
                <Icon class="btn-icon" name="i-lucide-arrow-right" aria-hidden="true" />
              </LocalizedLink>
            </p>
          </div>

          <dl class="faq-list">
            <div v-for="key in FAQ_KEYS" :key="key" class="faq-item">
              <dt class="faq-q">{{ t(`pro.faq.items.${key}.question`) }}</dt>
              <dd class="faq-a">{{ t(`pro.faq.items.${key}.answer`) }}</dd>
            </div>
          </dl>
        </div>
      </section>
    </main>

    <SiteFooter />
  </div>
</template>

<style scoped>
.pro-page {
  display: flex;
  min-height: 100dvh;
  flex-direction: column;
  background: var(--mc-bg);
  color: var(--mc-ink);
}

.band-inner {
  width: 100%;
  max-width: 1240px;
  margin-inline: auto;
  padding-inline: 48px;
}

/* Cutting-mat hero */
.pro-hero {
  padding-block: 40px;
  background-color: var(--mc-mat);
  background-image:
    linear-gradient(to right, rgb(255 255 255 / 4.5%) 1px, transparent 1px),
    linear-gradient(to bottom, rgb(255 255 255 / 4.5%) 1px, transparent 1px);
  background-size: 48px 48px;
  color: var(--mc-mat-text);
}

.pro-hero-copy {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 12px;
  max-width: 840px;
}

.pro-eyebrow {
  margin: 0;
  color: var(--mc-accent-on-mat);
  font-family: var(--mc-font-mono);
  font-size: 12px;
  font-weight: 500;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.pro-title {
  margin: 0;
  color: var(--mc-mat-text);
  font-family: var(--mc-font-display);
  font-size: clamp(2.2rem, 4.4vw, 3.45rem);
  font-weight: 700;
  letter-spacing: -0.03em;
  line-height: 1.04;
}

.pro-lede {
  max-width: 680px;
  margin: 0;
  color: var(--mc-mat-text);
  font-size: 17px;
  line-height: 1.55;
  opacity: 0.92;
}

.pro-status-banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 18px 24px;
}

.pro-status-banner .pro-hero-copy {
  flex: 1 1 440px;
}

.pro-status-body {
  margin: 0;
  color: var(--mc-mat-muted);
  font-size: 14px;
  line-height: 1.5;
}

/* Plans band */
.pro-plans-band {
  padding-block: 36px 48px;
  background: var(--mc-bg);
}

.plans-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 24px;
  align-items: stretch;
}

.plan-card {
  display: flex;
  flex-direction: column;
  gap: 24px;
  padding: 24px;
  border: 1px solid var(--mc-line);
  border-radius: 8px;
  background: var(--mc-bg);
}

.plans-grid.is-upgrade {
  grid-template-columns: minmax(0, 1fr);
}

@media (min-width: 761px) {
  .is-upgrade .plan-card {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
    align-items: center;
  }
}

.plan-card[aria-current='true'] {
  outline: 2px solid var(--mc-accent);
  outline-offset: 3px;
}

.plan-card.is-featured {
  border-color: var(--mc-mat);
  background: var(--mc-mat-deep);
  color: var(--mc-mat-text);
}

.plan-card-top {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.plan-name {
  margin: 0;
  font-family: var(--mc-font-display);
  font-size: 22px;
  font-weight: 700;
  letter-spacing: -0.02em;
}

.plan-card[aria-current='true'] .plan-name {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 10px;
}

.plan-selected {
  padding: 3px 8px;
  border-radius: 999px;
  background: #e3f4ec;
  color: #165c42;
  font-family: var(--mc-font-mono);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.plan-price {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 6px;
  margin: 0;
}

.plan-price-amount {
  overflow-wrap: anywhere;
  font-family: var(--mc-font-display);
  font-size: 38px;
  font-weight: 700;
  letter-spacing: -0.03em;
  line-height: 1;
}

.plan-price-period {
  color: var(--mc-muted);
  font-family: var(--mc-font-mono);
  font-size: 13px;
}

.plan-card.is-featured .plan-price-period {
  color: var(--mc-mat-muted);
}

.plans-grid + .plan-comparison {
  margin-top: 24px;
}

.plan-comparison {
  width: 100%;
  border-collapse: collapse;
  table-layout: fixed;
  overflow-wrap: anywhere;
  font-size: 16px;
  line-height: 1.4;
}

.plan-comparison th,
.plan-comparison td {
  padding: 14px 8px;
  text-align: center;
}

.plan-comparison th:first-child {
  padding-left: 0;
  text-align: left;
}

.plan-comparison thead {
  font-family: var(--mc-font-display);
  font-size: 18px;
}

.plan-comparison tbody tr {
  border-top: 1px solid var(--mc-line);
}

.plan-comparison tbody th {
  font-weight: 500;
}

.plan-comparison td:last-child {
  color: var(--mc-mat);
  font-weight: 600;
}

.plan-note {
  margin-top: 16px;
  color: var(--mc-muted);
  font-size: 14px;
  line-height: 1.5;
}

.plan-card-foot {
  margin-top: auto;
}

.upgrade-terms {
  margin: 0 0 12px;
  font-size: 15px;
  line-height: 1.5;
}

.plan-current-pill {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  margin: 0;
  padding: 10px 14px;
  border: 1px dashed var(--mc-line);
  border-radius: 4px;
  background: var(--mc-surface);
  color: var(--mc-muted);
  font-family: var(--mc-font-mono);
  font-size: 12.5px;
  font-weight: 600;
  text-align: center;
}

/* Buttons */
.btn {
  display: inline-flex;
  min-height: 44px;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 10px 18px;
  border: 1px solid transparent;
  border-radius: 4px;
  font-size: 14.5px;
  font-weight: 600;
  line-height: 1.2;
  text-align: center;
  cursor: pointer;
  transition:
    background 150ms ease,
    border-color 150ms ease,
    color 150ms ease;
}

.btn:disabled {
  opacity: 0.65;
  cursor: progress;
}

.btn-full {
  width: 100%;
}

.btn-accent {
  border-color: var(--mc-accent);
  background: var(--mc-accent);
  color: var(--mc-ink);
}

.btn-accent:hover:not(:disabled) {
  border-color: var(--mc-accent-on-mat);
  background: var(--mc-accent-on-mat);
}

.btn-ink {
  border-color: var(--mc-ink);
  background: var(--mc-ink);
  color: #ffffff;
}

.btn-ink:hover:not(:disabled) {
  border-color: var(--mc-mat);
  background: var(--mc-mat);
}

.btn-outline-ink {
  border-color: var(--mc-ink);
  background: transparent;
  color: var(--mc-ink);
}

.btn-outline-ink:hover:not(:disabled) {
  background: var(--mc-ink);
  color: #ffffff;
}

.btn-on-mat {
  border-color: var(--mc-mat-line);
  background: transparent;
  color: var(--mc-mat-text);
}

.btn-on-mat:hover:not(:disabled) {
  border-color: var(--mc-mat-text);
  background: rgb(255 255 255 / 8%);
}

.btn-icon {
  flex: none;
  width: 16px;
  height: 16px;
}

/* Promise band */
.pro-promise-band {
  padding-block: 64px;
  border-top: 1px solid var(--mc-line);
  border-bottom: 1px solid var(--mc-line);
  background: var(--mc-surface);
}

.promise-head {
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-width: 680px;
  margin-bottom: 32px;
}

.section-eyebrow {
  margin: 0;
  color: var(--mc-mat);
  font-family: var(--mc-font-mono);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.section-title {
  margin: 0;
  font-family: var(--mc-font-display);
  font-size: clamp(1.7rem, 3vw, 2.3rem);
  font-weight: 700;
  letter-spacing: -0.025em;
  line-height: 1.1;
}

.section-lede {
  margin: 0;
  color: var(--mc-muted);
  font-size: 16px;
  line-height: 1.55;
}

.promise-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 20px;
}

.promise-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 22px;
  border: 1px solid var(--mc-line);
  border-radius: 6px;
  background: var(--mc-bg);
}

.promise-num {
  color: var(--mc-accent);
  font-family: var(--mc-font-mono);
  font-size: 12px;
  font-weight: 600;
}

.promise-card-title {
  margin: 0;
  font-family: var(--mc-font-display);
  font-size: 17px;
  font-weight: 700;
}

.promise-card-body {
  margin: 0;
  color: var(--mc-muted);
  font-size: 14.5px;
  line-height: 1.5;
}

/* FAQ band */
.pro-faq-band {
  padding-block: 64px 80px;
  background: var(--mc-bg);
}

.faq-grid {
  display: grid;
  grid-template-columns: minmax(0, 280px) minmax(0, 1fr);
  gap: 48px;
  align-items: start;
}

.faq-intro {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.faq-support {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
  margin: 0;
  color: var(--mc-muted);
  font-size: 14.5px;
  line-height: 1.5;
}

.faq-support-link {
  display: inline-flex;
  min-height: 36px;
  align-items: center;
  gap: 6px;
  color: var(--mc-mat);
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 3px;
}

.faq-support-link:hover {
  color: var(--mc-accent);
}

.faq-list {
  display: flex;
  flex-direction: column;
}

.faq-item {
  padding-block: 20px;
  border-top: 1px solid var(--mc-line);
}

.faq-item:first-child {
  padding-top: 0;
  border-top: 0;
}

.faq-q {
  margin: 0 0 8px;
  font-family: var(--mc-font-display);
  font-size: 18px;
  font-weight: 700;
  line-height: 1.3;
}

.faq-a {
  margin: 0;
  color: var(--mc-muted);
  font-size: 15px;
  line-height: 1.6;
}

@media (max-width: 1024px) {
  .band-inner {
    padding-inline: 28px;
  }

  .plans-grid {
    gap: 12px;
  }

  .plan-card {
    padding: 16px;
    gap: 16px;
  }

  .plan-price {
    flex-direction: column;
  }

  .promise-grid {
    grid-template-columns: 1fr;
  }

  .faq-grid {
    grid-template-columns: 1fr;
    gap: 28px;
  }
}

@media (max-width: 760px) {
  .band-inner {
    padding-inline: 18px;
  }

  .pro-hero {
    padding-block: 20px;
  }

  .pro-title {
    font-size: 1.875rem;
    text-wrap: balance;
  }

  .pro-lede {
    font-size: 15px;
    line-height: 1.45;
  }

  .pro-status-banner .btn {
    width: 100%;
  }

  .pro-plans-band {
    padding-block: 20px 32px;
  }

  .plans-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .plan-card {
    gap: 12px;
    padding-block: 12px;
  }

  .plan-card-top {
    flex-direction: row;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 6px 12px;
  }

  .plan-name {
    font-size: 20px;
  }

  .plan-price {
    align-items: flex-end;
    text-align: right;
  }

  .plan-price-amount {
    font-size: 28px;
  }

  .plan-comparison {
    font-size: 14px;
  }

  .plan-comparison thead {
    font-size: 16px;
  }

  .plan-comparison th,
  .plan-comparison td {
    padding: 12px 4px;
  }

  .pro-promise-band,
  .pro-faq-band {
    padding-block: 44px;
  }
}
</style>

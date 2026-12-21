<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { router, usePage } from '@inertiajs/vue3'
import { Form } from '@adonisjs/inertia/vue'
import FanzinesLayout from '~/layouts/fanzines.vue'
import SeoHead from '~/components/seo_head.vue'
import SiteHeader from '~/components/site_header.vue'
import SiteFooter from '~/components/site_footer.vue'
import LocalizedLink from '~/components/localized_link.vue'
import Icon from '~/components/ui/icon.vue'
import { useI18n } from '~/composables/use_i18n'
import { useLocalizedRoute } from '~/composables/use_localized_route'
import { toLines } from '~/utils/text_lines'

defineOptions({ layout: FanzinesLayout })

type SupportTopic = 'export' | 'save' | 'billing' | 'bug' | 'idea' | 'other'
type SupportSource = 'editor' | 'pro' | 'footer'

const SUPPORT_EMAIL = 'info@fanzines.app'
const TOPIC_OPTIONS: readonly SupportTopic[] = ['export', 'save', 'billing', 'bug', 'idea', 'other']
const SUMMARY_KEYS = ['emailReply', 'noSecrets', 'fallback'] as const
const FAQ_KEYS = ['printing', 'backups', 'cloudLimits', 'proBilling', 'accountDeletion'] as const
const TIP_KEYS = ['device', 'steps', 'privacy'] as const

const props = defineProps<{
  initialTopic: SupportTopic | null
  source: SupportSource | null
  supportAvailable: boolean
}>()

const { t } = useI18n()
const { localizedForm } = useLocalizedRoute()
const page = usePage()

const user = computed(() => page.props.user)
const isSignedIn = computed(() => Boolean(user.value))

const topic = ref<SupportTopic | ''>(props.initialTopic ?? '')
const email = ref(user.value?.email ?? '')
const name = ref(user.value?.fullName ?? '')
const message = ref('')

const isSubmitting = ref(false)
const showSuccess = ref(Boolean(page.flash?.supportSubmitted))
const serverUnavailable = ref(Boolean(page.flash?.supportUnavailable))
const clientNetworkError = ref(false)

watch(
  () => props.initialTopic,
  (nextTopic) => {
    if (nextTopic) {
      topic.value = nextTopic
    }
  }
)

watch(
  () => page.props.user,
  (nextUser) => {
    if (!nextUser) return
    if (!email.value) email.value = nextUser.email
    if (!name.value && nextUser.fullName) name.value = nextUser.fullName
  }
)

watch(
  () => page.flash,
  (flash) => {
    if (flash?.supportSubmitted) {
      showSuccess.value = true
      serverUnavailable.value = false
      clientNetworkError.value = false
      message.value = ''
    }
    if (flash?.supportUnavailable) {
      serverUnavailable.value = true
      showSuccess.value = false
    }
  }
)

const formAction = computed(() => localizedForm('support_messages.store'))

const showUnavailableBanner = computed(() => serverUnavailable.value || clientNetworkError.value)

const directMailtoHref = computed(() => {
  const topicLabel = topic.value
    ? t(`support.form.fields.topic.options.${topic.value}`)
    : t('support.seo.title')
  const subject = t('support.mailto.subject', { topic: topicLabel })
  const parts = [`subject=${encodeURIComponent(subject)}`]
  if (message.value.trim()) {
    parts.push(`body=${encodeURIComponent(message.value.trim())}`)
  }
  return `mailto:${SUPPORT_EMAIL}?${parts.join('&')}`
})

function splitByEmail(text: string): { before: string; after: string } {
  const [before = '', after = ''] = text.split('{email}')
  return { before, after }
}

function handleFormStart() {
  isSubmitting.value = true
  serverUnavailable.value = false
  clientNetworkError.value = false
}

function handleFormFinish() {
  isSubmitting.value = false
}

function resetAfterSuccess() {
  showSuccess.value = false
  serverUnavailable.value = false
  clientNetworkError.value = false
}

let stopNetworkError: (() => void) | undefined
let stopHttpException: (() => void) | undefined

onMounted(() => {
  stopNetworkError = router.on('networkError', (event) => {
    if (!isSubmitting.value) return
    event.preventDefault()
    isSubmitting.value = false
    clientNetworkError.value = true
  })

  stopHttpException = router.on('httpException', (event) => {
    if (!isSubmitting.value) return
    event.preventDefault()
    isSubmitting.value = false
    clientNetworkError.value = true
  })
})

onUnmounted(() => {
  stopNetworkError?.()
  stopHttpException?.()
})
</script>

<template>
  <SeoHead
    route="support_messages.create"
    :title="t('support.seo.title')"
    :social-title="`${t('support.seo.title')} | Fanzines`"
    :description="t('support.seo.description')"
    :social-description="t('support.seo.socialDescription')"
    :image-alt="t('support.seo.imageAlt')"
  />

  <div class="support-page">
    <a class="skip-link" href="#support-content">{{ t('home.skip') }}</a>

    <SiteHeader active="support" />

    <main id="support-content">
      <section class="support-hero" aria-labelledby="support-title">
        <div class="band-inner support-hero-grid">
          <div class="support-hero-copy">
            <p class="support-tag">{{ t('support.hero.eyebrow') }}</p>
            <h1 id="support-title" class="support-title">
              <span v-for="line in toLines(t('support.hero.title'))" :key="line">{{ line }}</span>
            </h1>
            <p class="support-lede">{{ t('support.hero.lede') }}</p>
          </div>

          <aside class="summary-card" :aria-label="t('support.summary.title')">
            <p class="summary-eyebrow">{{ t('support.summary.title') }}</p>
            <ul class="summary-list">
              <li v-for="(itemKey, index) in SUMMARY_KEYS" :key="itemKey" class="summary-item">
                <span class="summary-num" aria-hidden="true">{{
                  String(index + 1).padStart(2, '0')
                }}</span>
                <span v-if="itemKey === 'fallback'">
                  {{ splitByEmail(t('support.summary.items.fallback')).before
                  }}<a :href="`mailto:${SUPPORT_EMAIL}`" class="summary-link">{{ SUPPORT_EMAIL }}</a
                  >{{ splitByEmail(t('support.summary.items.fallback')).after }}
                </span>
                <span v-else>{{ t(`support.summary.items.${itemKey}`) }}</span>
              </li>
            </ul>
          </aside>
        </div>
      </section>

      <section class="support-faq-band" aria-labelledby="support-faq-title">
        <div class="band-inner">
          <div class="section-head">
            <p class="section-eyebrow">{{ t('support.faq.eyebrow') }}</p>
            <h2 id="support-faq-title" class="section-title">{{ t('support.faq.title') }}</h2>
            <p class="section-lede">{{ t('support.faq.lede') }}</p>
          </div>

          <div class="faq-accordion">
            <details
              v-for="faqKey in FAQ_KEYS"
              :key="faqKey"
              class="faq-details"
              :data-testid="`support-faq-${faqKey}`"
            >
              <summary class="faq-summary">
                <Icon class="faq-chevron" name="i-lucide-chevron-right" aria-hidden="true" />
                <span>{{ t(`support.faq.items.${faqKey}.question`) }}</span>
              </summary>
              <div class="faq-panel">
                <p v-if="faqKey === 'accountDeletion'" class="faq-answer">
                  {{ splitByEmail(t('support.faq.items.accountDeletion.answer')).before
                  }}<a :href="`mailto:${SUPPORT_EMAIL}`" class="inline-link">{{ SUPPORT_EMAIL }}</a
                  >{{ splitByEmail(t('support.faq.items.accountDeletion.answer')).after }}
                </p>
                <p v-else class="faq-answer">
                  {{ t(`support.faq.items.${faqKey}.answer`) }}
                </p>

                <LocalizedLink v-if="faqKey === 'printing'" to="guide" class="faq-link">
                  {{ t('support.faq.items.printing.linkLabel') }}
                  <Icon class="btn-icon" name="i-lucide-arrow-right" aria-hidden="true" />
                </LocalizedLink>
                <LocalizedLink
                  v-else-if="faqKey === 'cloudLimits'"
                  :to="isSignedIn ? 'zines' : 'pro'"
                  class="faq-link"
                >
                  {{
                    isSignedIn
                      ? t('support.faq.items.cloudLimits.linkLabel')
                      : t('support.faq.items.proBilling.linkLabel')
                  }}
                  <Icon class="btn-icon" name="i-lucide-arrow-right" aria-hidden="true" />
                </LocalizedLink>
                <LocalizedLink v-else-if="faqKey === 'proBilling'" to="pro" class="faq-link">
                  {{ t('support.faq.items.proBilling.linkLabel') }}
                  <Icon class="btn-icon" name="i-lucide-arrow-right" aria-hidden="true" />
                </LocalizedLink>
                <LocalizedLink
                  v-else-if="faqKey === 'accountDeletion'"
                  to="privacy"
                  class="faq-link"
                >
                  {{ t('support.faq.items.accountDeletion.linkLabel') }}
                  <Icon class="btn-icon" name="i-lucide-arrow-right" aria-hidden="true" />
                </LocalizedLink>
              </div>
            </details>
          </div>
        </div>
      </section>

      <section class="support-contact-band" aria-labelledby="support-form-title">
        <div class="band-inner support-contact-grid">
          <div class="support-form-column">
            <div class="section-head">
              <p class="section-eyebrow">{{ t('support.form.eyebrow') }}</p>
              <h2 id="support-form-title" class="section-title">{{ t('support.form.title') }}</h2>
              <p class="section-lede">{{ t('support.form.lede') }}</p>
            </div>

            <div
              v-if="showSuccess"
              class="status-card is-success"
              role="status"
              data-testid="support-success"
            >
              <div class="status-head">
                <Icon class="status-icon" name="i-lucide-circle-check" aria-hidden="true" />
                <h3 class="status-title">{{ t('support.form.success.title') }}</h3>
              </div>
              <p class="status-body">{{ t('support.form.success.body') }}</p>
              <button type="button" class="btn btn-outline-ink" @click="resetAfterSuccess">
                {{ t('support.form.success.sendAnother') }}
              </button>
            </div>

            <div
              v-else-if="!props.supportAvailable"
              class="status-card is-fallback"
              role="status"
              data-testid="support-unavailable"
            >
              <div class="status-head">
                <Icon class="status-icon" name="i-lucide-mail" aria-hidden="true" />
                <h3 class="status-title">{{ t('support.form.unavailable.title') }}</h3>
              </div>
              <p class="status-body">{{ t('support.form.unavailable.body') }}</p>
              <a :href="directMailtoHref" class="btn btn-accent">
                <Icon class="btn-icon" name="i-lucide-mail" aria-hidden="true" />
                <span>{{ t('support.form.unavailable.cta', { email: SUPPORT_EMAIL }) }}</span>
              </a>
            </div>

            <Form
              v-else
              v-slot="{ errors, processing }"
              v-bind="formAction"
              :options="{ preserveScroll: true }"
              class="support-form"
              @start="handleFormStart"
              @finish="handleFormFinish"
            >
              <div
                v-if="showUnavailableBanner"
                class="status-card is-alert"
                role="alert"
                data-testid="support-fallback-alert"
              >
                <div class="status-head">
                  <Icon class="status-icon" name="i-lucide-triangle-alert" aria-hidden="true" />
                  <p class="status-title">{{ t('support.form.unavailable.title') }}</p>
                </div>
                <p class="status-body">{{ t('support.form.unavailable.submitError') }}</p>
                <a :href="directMailtoHref" class="btn btn-accent">
                  <Icon class="btn-icon" name="i-lucide-mail" aria-hidden="true" />
                  <span>{{ t('support.form.unavailable.cta', { email: SUPPORT_EMAIL }) }}</span>
                </a>
              </div>

              <input v-if="props.source" type="hidden" name="from" :value="props.source" />

              <div class="sr-only" aria-hidden="true">
                <label for="support-website">Website</label>
                <input
                  id="support-website"
                  type="text"
                  name="website"
                  tabindex="-1"
                  autocomplete="off"
                />
              </div>

              <div class="form-field">
                <label for="support-topic" class="field-label">
                  {{ t('support.form.fields.topic.label') }}
                  <span class="field-required" aria-hidden="true">*</span>
                </label>
                <select
                  id="support-topic"
                  v-model="topic"
                  name="topic"
                  class="field-control field-select"
                  required
                  :aria-invalid="errors.topic ? 'true' : 'false'"
                  :aria-describedby="errors.topic ? 'support-topic-error' : undefined"
                >
                  <option value="" disabled>
                    {{ t('support.form.fields.topic.placeholder') }}
                  </option>
                  <option v-for="option in TOPIC_OPTIONS" :key="option" :value="option">
                    {{ t(`support.form.fields.topic.options.${option}`) }}
                  </option>
                </select>
                <p v-if="errors.topic" id="support-topic-error" class="field-error" role="alert">
                  {{ errors.topic }}
                </p>
              </div>

              <div class="form-field">
                <label for="support-email" class="field-label">
                  {{ t('support.form.fields.email.label') }}
                  <span class="field-required" aria-hidden="true">*</span>
                </label>
                <input
                  id="support-email"
                  v-model="email"
                  type="email"
                  name="email"
                  class="field-control"
                  required
                  maxlength="254"
                  autocomplete="email"
                  autocorrect="off"
                  autocapitalize="none"
                  spellcheck="false"
                  enterkeyhint="next"
                  :aria-invalid="errors.email ? 'true' : 'false'"
                  :aria-describedby="
                    errors.email ? 'support-email-hint support-email-error' : 'support-email-hint'
                  "
                />
                <p id="support-email-hint" class="field-hint">
                  {{
                    isSignedIn
                      ? t('support.form.signedInNote')
                      : t('support.form.fields.email.hint')
                  }}
                </p>
                <p v-if="errors.email" id="support-email-error" class="field-error" role="alert">
                  {{ errors.email }}
                </p>
              </div>

              <div class="form-field">
                <label for="support-name" class="field-label">
                  {{ t('support.form.fields.name.label') }}
                  <span class="field-optional">({{ t('support.form.fields.name.optional') }})</span>
                </label>
                <input
                  id="support-name"
                  v-model="name"
                  type="text"
                  name="name"
                  class="field-control"
                  maxlength="120"
                  autocomplete="name"
                  enterkeyhint="next"
                  :aria-invalid="errors.name ? 'true' : 'false'"
                  :aria-describedby="errors.name ? 'support-name-error' : undefined"
                />
                <p v-if="errors.name" id="support-name-error" class="field-error" role="alert">
                  {{ errors.name }}
                </p>
              </div>

              <div class="form-field">
                <label for="support-message" class="field-label">
                  {{ t('support.form.fields.message.label') }}
                  <span class="field-required" aria-hidden="true">*</span>
                </label>
                <textarea
                  id="support-message"
                  v-model="message"
                  name="message"
                  rows="6"
                  minlength="10"
                  maxlength="4000"
                  required
                  class="field-control field-textarea"
                  :aria-invalid="errors.message ? 'true' : 'false'"
                  :aria-describedby="
                    errors.message
                      ? 'support-message-hint support-message-error'
                      : 'support-message-hint'
                  "
                />
                <p id="support-message-hint" class="field-hint">
                  {{ t('support.form.fields.message.hint') }}
                </p>
                <p
                  v-if="errors.message"
                  id="support-message-error"
                  class="field-error"
                  role="alert"
                >
                  {{ errors.message }}
                </p>
              </div>

              <div class="form-actions">
                <button
                  type="submit"
                  class="btn btn-accent"
                  :disabled="processing"
                  data-testid="support-submit-btn"
                >
                  <Icon
                    :name="processing ? 'i-lucide-loader-circle' : 'i-lucide-send'"
                    class="btn-icon"
                    :class="{ 'is-spinning': processing }"
                    aria-hidden="true"
                  />
                  <span>{{
                    processing ? t('support.form.submitting') : t('support.form.submit')
                  }}</span>
                </button>
                <p class="reply-note">{{ t('support.form.replyNote') }}</p>
              </div>
            </Form>
          </div>

          <aside class="support-aside">
            <div class="aside-card">
              <p class="aside-title">{{ t('support.aside.directTitle') }}</p>
              <p class="aside-body">
                {{ splitByEmail(t('support.aside.directBody')).before
                }}<a :href="`mailto:${SUPPORT_EMAIL}`" class="inline-link">{{ SUPPORT_EMAIL }}</a
                >{{ splitByEmail(t('support.aside.directBody')).after }}
              </p>
            </div>

            <div class="aside-card">
              <p class="aside-title">{{ t('support.aside.tipsTitle') }}</p>
              <ul class="tips-list">
                <li v-for="tipKey in TIP_KEYS" :key="tipKey" class="tips-item">
                  {{ t(`support.aside.tips.${tipKey}`) }}
                </li>
              </ul>
            </div>
          </aside>
        </div>
      </section>
    </main>

    <SiteFooter />
  </div>
</template>

<style scoped>
.support-page {
  display: flex;
  min-width: 320px;
  min-height: 100dvh;
  flex-direction: column;
  overflow-x: clip;
  background: var(--mc-bg);
  color: var(--mc-ink);
  font-family: var(--mc-font-ui);
}

.support-page a:focus-visible,
.support-page button:focus-visible,
.support-page summary:focus-visible,
.support-page input:focus-visible,
.support-page select:focus-visible,
.support-page textarea:focus-visible {
  outline: 2px solid var(--mc-accent);
  outline-offset: 2px;
  border-radius: 3px;
}

.skip-link {
  position: fixed;
  top: 10px;
  left: 10px;
  z-index: 40;
  padding: 10px 14px;
  border-radius: 4px;
  background: var(--mc-accent);
  color: var(--mc-ink);
  font-weight: 600;
  transform: translateY(-160%);
  transition: transform 160ms ease;
}

.skip-link:focus {
  transform: translateY(0);
}

.band-inner {
  width: 100%;
  max-width: 1240px;
  margin-inline: auto;
  padding-inline: 48px;
}

/* Cutting-mat hero */

.support-hero {
  padding-block: 52px 64px;
  background-color: var(--mc-mat);
  background-image:
    linear-gradient(to right, rgb(255 255 255 / 4.5%) 1px, transparent 1px),
    linear-gradient(to bottom, rgb(255 255 255 / 4.5%) 1px, transparent 1px);
  background-size: 48px 48px;
  color: var(--mc-mat-text);
}

.support-hero-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);
  align-items: end;
  gap: 56px;
}

.support-hero-copy {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 18px;
  min-width: 0;
}

.support-tag {
  margin: 0;
  color: var(--mc-mat-muted);
  font-family: var(--mc-font-mono);
  font-size: 12px;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}

.support-title {
  margin: 0;
  color: var(--mc-mat-text);
  font-family: var(--mc-font-display);
  font-size: clamp(2.25rem, 4.4vw, 3.6rem);
  font-weight: 700;
  letter-spacing: -0.03em;
  line-height: 1.03;
}

.support-title span {
  display: block;
}

.support-lede {
  max-width: 580px;
  margin: 0;
  color: var(--mc-mat-text);
  font-size: 17px;
  line-height: 1.55;
  opacity: 0.92;
}

.summary-card {
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: 28px;
  border: 1px solid var(--mc-mat-line);
  border-radius: 6px;
  background: rgb(20 44 38 / 72%);
}

.summary-eyebrow {
  margin: 0;
  color: var(--mc-accent-on-mat);
  font-family: var(--mc-font-mono);
  font-size: 12px;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}

.summary-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.summary-item {
  display: flex;
  align-items: flex-start;
  gap: 14px;
  color: var(--mc-mat-text);
  font-size: 15px;
  line-height: 1.5;
}

.summary-num {
  flex: none;
  color: var(--mc-accent-on-mat);
  font-family: var(--mc-font-mono);
  font-size: 13px;
  line-height: 1.6;
}

.summary-link {
  color: var(--mc-accent-on-mat);
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 3px;
}

/* Section headers */

.section-head {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-width: 680px;
  margin-bottom: 28px;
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
  color: var(--mc-ink);
  font-family: var(--mc-font-display);
  font-size: clamp(1.6rem, 2.8vw, 2.15rem);
  font-weight: 700;
  letter-spacing: -0.025em;
  line-height: 1.12;
}

.section-lede {
  margin: 0;
  color: var(--mc-muted);
  font-size: 16px;
  line-height: 1.55;
}

/* Troubleshooting FAQ Band */

.support-faq-band {
  padding-block: 56px;
  border-bottom: 1px solid var(--mc-line);
  background: var(--mc-bg);
}

.faq-accordion {
  display: flex;
  flex-direction: column;
  max-width: 820px;
  border-top: 1px solid var(--mc-line);
}

.faq-details {
  border-bottom: 1px solid var(--mc-line);
}

.faq-summary {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 52px;
  padding: 16px 4px;
  color: var(--mc-ink);
  font-size: 16px;
  font-weight: 600;
  line-height: 1.4;
  list-style: none;
  cursor: pointer;
}

.faq-summary::-webkit-details-marker {
  display: none;
}

.faq-summary:hover {
  color: var(--mc-mat);
}

.faq-chevron {
  flex: none;
  width: 18px;
  height: 18px;
  color: var(--mc-accent);
  rotate: 0deg;
}

.faq-details[open] > .faq-summary .faq-chevron {
  rotate: 90deg;
}

@media (prefers-reduced-motion: no-preference) {
  .faq-chevron {
    transition: rotate 180ms ease;
  }

  .faq-details::details-content {
    transition:
      block-size 220ms ease,
      content-visibility 220ms ease;
    transition-behavior: allow-discrete;
  }
}

.faq-details::details-content {
  interpolate-size: allow-keywords;
  overflow: clip;
  contain: layout;
}

.faq-details:not([open])::details-content {
  block-size: 0;
}

.faq-panel {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 10px;
  padding: 0 4px 18px 30px;
}

.faq-answer {
  margin: 0;
  color: var(--mc-muted);
  font-size: 15px;
  line-height: 1.65;
}

.faq-link {
  display: inline-flex;
  min-height: 36px;
  align-items: center;
  gap: 6px;
  color: var(--mc-mat);
  font-size: 14px;
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 3px;
}

.faq-link:hover {
  color: var(--mc-accent);
}

/* Contact Form Band */

.support-contact-band {
  padding-block: 64px 88px;
  background: var(--mc-surface);
}

.support-contact-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 320px;
  align-items: start;
  gap: 56px;
}

.support-form-column {
  min-width: 0;
}

.support-form {
  display: flex;
  flex-direction: column;
  gap: 22px;
  padding: 32px;
  border: 1px solid var(--mc-line);
  border-radius: 8px;
  background: var(--mc-bg);
}

.form-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.field-label {
  display: inline-flex;
  align-items: baseline;
  gap: 6px;
  color: var(--mc-ink);
  font-size: 14.5px;
  font-weight: 600;
  line-height: 1.35;
}

.field-required {
  color: var(--mc-accent-hover);
}

.field-optional {
  color: var(--mc-muted);
  font-size: 13px;
  font-weight: 400;
}

.field-control {
  width: 100%;
  min-height: 48px;
  padding: 11px 14px;
  border: 1px solid #9ea49f;
  border-radius: 6px;
  background: var(--mc-bg);
  color: var(--mc-ink);
  font-size: max(1rem, 1em);
  line-height: 1.45;
  transition: border-color 150ms ease;
}

.field-control:hover {
  border-color: var(--mc-ink);
}

.field-control:user-invalid,
.field-control[aria-invalid='true'] {
  border-color: #b42318;
}

.field-textarea {
  min-height: 148px;
  resize: vertical;
}

.field-hint {
  margin: 0;
  color: var(--mc-muted);
  font-size: 13px;
  line-height: 1.45;
}

.field-error {
  margin: 0;
  color: #b42318;
  font-size: 13.5px;
  font-weight: 500;
  line-height: 1.4;
}

.form-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 14px 18px;
  padding-top: 4px;
}

.reply-note {
  margin: 0;
  color: var(--mc-muted);
  font-size: 13.5px;
  line-height: 1.45;
}

/* Status & fallback cards */

.status-card {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 14px;
  padding: 24px;
  border: 1px solid var(--mc-line);
  border-radius: 8px;
  background: var(--mc-bg);
}

.status-card.is-success {
  border-color: rgb(29 63 54 / 35%);
  background: #f1f8f5;
}

.status-card.is-alert,
.status-card.is-fallback {
  border-color: rgb(232 97 47 / 45%);
  background: #fff6f2;
}

.status-head {
  display: flex;
  align-items: center;
  gap: 10px;
}

.status-icon {
  flex: none;
  width: 20px;
  height: 20px;
  color: var(--mc-mat);
}

.status-card.is-alert .status-icon,
.status-card.is-fallback .status-icon {
  color: var(--mc-accent-hover);
}

.status-title {
  margin: 0;
  color: var(--mc-ink);
  font-family: var(--mc-font-display);
  font-size: 20px;
  font-weight: 700;
  line-height: 1.25;
}

.status-body {
  margin: 0;
  color: var(--mc-ink);
  font-size: 15px;
  line-height: 1.55;
}

/* Aside */

.support-aside {
  position: sticky;
  top: 32px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.aside-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 22px;
  border: 1px solid var(--mc-line);
  border-radius: 8px;
  background: var(--mc-bg);
}

.aside-title {
  margin: 0;
  color: var(--mc-ink);
  font-size: 15px;
  font-weight: 600;
  line-height: 1.3;
}

.aside-body {
  margin: 0;
  color: var(--mc-muted);
  font-size: 14px;
  line-height: 1.55;
}

.tips-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-left: 18px;
  list-style: disc;
}

.tips-item {
  color: var(--mc-muted);
  font-size: 14px;
  line-height: 1.5;
}

.tips-item::marker {
  color: var(--mc-accent);
}

.inline-link {
  color: var(--mc-ink);
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 3px;
}

.inline-link:hover {
  color: var(--mc-accent);
}

/* Buttons */

.btn {
  display: inline-flex;
  min-height: 48px;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 12px 20px;
  border: 1px solid transparent;
  border-radius: 6px;
  font-family: var(--mc-font-ui);
  font-size: 15px;
  font-weight: 600;
  line-height: 1.2;
  cursor: pointer;
  transition:
    background 160ms ease,
    border-color 160ms ease,
    color 160ms ease;
}

.btn:disabled {
  opacity: 0.65;
  cursor: progress;
}

.btn-accent {
  background: var(--mc-accent);
  color: var(--mc-ink);
}

.btn-accent:hover:not(:disabled) {
  background: var(--mc-accent-hover);
  color: #ffffff;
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

.btn-icon {
  flex: none;
  width: 16px;
  height: 16px;
}

.is-spinning {
  animation: support-spin 900ms linear infinite;
}

@keyframes support-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (max-width: 1024px) {
  .band-inner {
    padding-inline: 28px;
  }

  .support-hero-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 32px;
  }

  .support-contact-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 32px;
  }

  .support-aside {
    position: static;
  }
}

@media (max-width: 760px) {
  .band-inner {
    padding-inline: 18px;
  }

  .support-hero {
    padding-block: 36px 44px;
  }

  .summary-card {
    padding: 20px;
  }

  .support-faq-band {
    padding-block: 44px;
  }

  .support-contact-band {
    padding-block: 44px 64px;
  }

  .support-form {
    padding: 20px;
  }

  .faq-panel {
    padding-left: 4px;
  }
}
</style>

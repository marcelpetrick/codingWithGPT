<script setup lang="ts">
import { computed } from 'vue'
import { Head, usePage } from '@inertiajs/vue3'
import { Form } from '@adonisjs/inertia/vue'
import { useZineAnalytics } from '~/composables/use_zine_analytics'
import { useI18n } from '~/composables/use_i18n'
import { useAuthPlan } from '~/composables/use_auth_plan'
import SiteHeader from '~/components/site_header.vue'
import LocalizedLink from '~/components/localized_link.vue'
import { toLines } from '~/utils/text_lines'

defineProps<{
  mode: 'login' | 'signup'
}>()

const { t, locale } = useI18n()
const authPlan = useAuthPlan()
const page = usePage()
const { trackZineEvent } = useZineAnalytics('auth')
const lastLoginMethod = computed(() => page.props.lastLoginMethod)

const TERMS_TOKEN = '__TERMS__'
const PRIVACY_TOKEN = '__PRIVACY__'

const legalNoticeParts = computed(() =>
  t('auth.google.legal', {
    terms: TERMS_TOKEN,
    privacy: PRIVACY_TOKEN,
  }).split(new RegExp(`(${TERMS_TOKEN}|${PRIVACY_TOKEN})`))
)
</script>

<template>
  <Head :title="t(`auth.${mode}.headTitle`)">
    <meta name="robots" content="noindex, nofollow" />
  </Head>

  <div class="auth-page">
    <SiteHeader active="auth" :show-nav="false" />

    <main class="auth-main">
      <section class="auth-card" :aria-labelledby="`auth-${mode}-title`">
        <p class="auth-tag">{{ t(`auth.${mode}.tag`) }}</p>

        <h1 :id="`auth-${mode}-title`" class="auth-title">
          <span v-for="line in toLines(t(`auth.${mode}.title`))" :key="line">{{ line }}</span>
        </h1>

        <p v-if="authPlan" class="auth-subtitle">
          {{
            t('auth.reviewPlan', {
              plan: t(
                authPlan.plan === 'annual' ? 'billing.plans.proAnnual' : 'billing.plans.proLifetime'
              ),
            })
          }}
        </p>
        <p v-else class="auth-subtitle">{{ t(`auth.${mode}.subtitle`) }}</p>

        <Form
          v-slot="{ processing }"
          route="social_auth.redirect"
          :params="{ provider: 'google' }"
          class="auth-form"
          @start="trackZineEvent('sign_in_started', { intent: mode, plan: authPlan?.plan })"
        >
          <template v-if="authPlan">
            <input type="hidden" name="locale" :value="locale" />
            <input type="hidden" name="plan" :value="authPlan.plan" />
          </template>
          <div class="provider-wrap">
            <button type="submit" class="google-button" :disabled="processing">
              <svg class="google-mark" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.53 5.53 0 0 1-2.4 3.63v3h3.88c2.27-2.09 3.54-5.17 3.54-8.87Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.07 7.94-2.91l-3.88-3c-1.08.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.29A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.29V6.61H1.28a12 12 0 0 0 0 10.78l4-3.1Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4 3.1c.95-2.84 3.6-4.95 6.72-4.95Z"
                />
              </svg>
              <span>{{
                processing ? t('auth.google.redirecting') : t('auth.google.continue')
              }}</span>
            </button>

            <span v-if="lastLoginMethod === 'google'" class="last-used-badge">
              {{ t('auth.google.lastUsed') }}
            </span>
          </div>
        </Form>

        <p class="auth-note">{{ t('auth.google.note') }}</p>

        <p class="auth-legal">
          <template v-for="(part, index) in legalNoticeParts" :key="index">
            <LocalizedLink v-if="part === TERMS_TOKEN" to="terms" class="auth-legal-link">
              {{ t('auth.google.terms') }}
            </LocalizedLink>
            <LocalizedLink v-else-if="part === PRIVACY_TOKEN" to="privacy" class="auth-legal-link">
              {{ t('auth.google.privacy') }}
            </LocalizedLink>
            <template v-else>{{ part }}</template>
          </template>
        </p>

        <p class="auth-switch">
          <span>{{ t(`auth.${mode}.switchPrompt`) }}</span>
          <LocalizedLink
            :to="mode === 'login' ? 'signup' : 'login'"
            :qs="authPlan"
            class="auth-switch-link"
          >
            {{ t(`auth.${mode}.switchAction`) }}
          </LocalizedLink>
        </p>
      </section>
    </main>
  </div>
</template>

<style scoped>
.auth-page {
  display: flex;
  min-height: 100dvh;
  flex-direction: column;
  overflow-x: clip;
  background-color: var(--mc-mat);
  background-image:
    linear-gradient(to right, rgb(255 255 255 / 4.5%) 1px, transparent 1px),
    linear-gradient(to bottom, rgb(255 255 255 / 4.5%) 1px, transparent 1px);
  background-size: 48px 48px;
  color: var(--mc-ink);
  font-family: var(--mc-font-ui);
}

.auth-page a:focus-visible,
.auth-page button:focus-visible {
  outline: 2px solid var(--mc-accent);
  outline-offset: 3px;
  border-radius: 2px;
}

.auth-main {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  padding: 40px 24px 80px;
}

.auth-card {
  display: flex;
  width: min(460px, 100%);
  flex-direction: column;
  align-items: flex-start;
  gap: 20px;
  padding: 40px 36px;
  border: 1px solid var(--mc-line);
  border-radius: 6px;
  background: var(--mc-bg);
  box-shadow: 0 28px 64px rgb(8 20 16 / 40%);
}

.auth-tag {
  margin: 0;
  color: var(--mc-mat);
  font-family: var(--mc-font-mono);
  font-size: 12px;
  font-weight: 500;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}

.auth-title {
  margin: 0;
  color: var(--mc-ink);
  font-family: var(--mc-font-display);
  font-size: clamp(2.1rem, 4.5vw, 2.75rem);
  font-weight: 700;
  letter-spacing: -0.025em;
  line-height: 1.04;
}

.auth-title span {
  display: block;
}

.auth-subtitle {
  margin: 0;
  color: var(--mc-muted);
  font-size: 16px;
  line-height: 1.5;
}

.auth-form {
  width: 100%;
  margin-top: 6px;
}

.provider-wrap {
  position: relative;
  width: 100%;
}

.google-button {
  display: inline-flex;
  width: 100%;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 14px 20px;
  border: 1px solid var(--mc-ink);
  border-radius: 4px;
  background: var(--mc-bg);
  color: var(--mc-ink);
  font-size: 15px;
  font-weight: 600;
  line-height: 1.25;
  cursor: pointer;
  transition:
    background 150ms ease,
    border-color 150ms ease,
    transform 150ms ease;
}

.google-button:hover:not(:disabled) {
  background: var(--mc-surface);
}

.google-button:active:not(:disabled) {
  transform: translateY(1px);
}

.google-button:disabled {
  opacity: 0.65;
  cursor: wait;
}

.google-mark {
  flex: none;
  width: 20px;
  height: 20px;
}

.last-used-badge {
  position: absolute;
  top: -11px;
  right: 12px;
  padding: 3px 8px;
  border-radius: 3px;
  background: var(--mc-mat);
  color: var(--mc-mat-text);
  font-family: var(--mc-font-mono);
  font-size: 11px;
  line-height: 1.2;
}

.auth-note {
  margin: 0;
  color: var(--mc-muted);
  font-size: 14px;
  line-height: 1.5;
}

.auth-legal {
  margin: -8px 0 0;
  color: var(--mc-muted);
  font-size: 13px;
  line-height: 1.5;
}

.auth-legal-link {
  color: var(--mc-ink);
  font-weight: 500;
  text-decoration: underline;
  text-underline-offset: 3px;
}

.auth-legal-link:hover {
  color: var(--mc-accent);
}

.auth-switch {
  display: flex;
  width: 100%;
  flex-wrap: wrap;
  gap: 8px;
  margin: 4px 0 0;
  padding-top: 20px;
  border-top: 1px solid var(--mc-line);
  color: var(--mc-muted);
  font-size: 15px;
}

.auth-switch-link {
  color: var(--mc-ink);
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 4px;
}

.auth-switch-link:hover {
  color: var(--mc-accent);
}

@media (max-width: 760px) {
  .auth-main {
    padding: 24px 18px 56px;
  }

  .auth-card {
    padding: 28px 22px;
  }
}
</style>

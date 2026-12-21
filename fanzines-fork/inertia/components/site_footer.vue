<script setup lang="ts">
import { useI18n } from '~/composables/use_i18n'
import LocalizedLink from '~/components/localized_link.vue'
import LocaleSwitch from '~/components/locale_switch.vue'
import ClientOnly from '~/components/ui/client_only.vue'
import Icon from '~/components/ui/icon.vue'

const { t } = useI18n()
</script>

<template>
  <footer class="mc-footer">
    <div class="mc-footer-inner">
      <div class="mc-footer-brand-group">
        <LocalizedLink to="home" class="mc-footer-brand">fanzines.app</LocalizedLink>
        <p>{{ t('home.houseZine.p2Title') }}</p>
        <a
          class="mc-footer-by"
          href="https://krthr.co"
          target="_blank"
          rel="author me noopener noreferrer"
        >
          {{ t('home.footer.by') }}
        </a>
      </div>

      <nav aria-labelledby="footer-explore">
        <h2 id="footer-explore">{{ t('home.footer.explore') }}</h2>
        <LocalizedLink to="templates">{{ t('home.nav.templates') }}</LocalizedLink>
        <LocalizedLink to="guide">{{ t('home.footer.guide') }}</LocalizedLink>
        <LocalizedLink to="comparison">{{ t('home.footer.comparison') }}</LocalizedLink>
        <LocalizedLink to="pro">{{ t('home.footer.pro') }}</LocalizedLink>
        <LocalizedLink to="support" :qs="{ from: 'footer' }">{{
          t('home.footer.support')
        }}</LocalizedLink>
      </nav>

      <nav aria-labelledby="footer-project">
        <h2 id="footer-project">{{ t('home.footer.project') }}</h2>
        <a href="https://github.com/krthr/fanzines.app" target="_blank" rel="noopener noreferrer">
          GitHub
          <Icon class="mc-footer-external" name="i-lucide-external-link" aria-hidden="true" />
        </a>
        <a
          href="https://www.instagram.com/wilson__tovar/"
          target="_blank"
          rel="me noopener noreferrer"
        >
          Instagram
          <Icon class="mc-footer-external" name="i-lucide-external-link" aria-hidden="true" />
        </a>
      </nav>

      <nav aria-labelledby="footer-legal">
        <h2 id="footer-legal">{{ t('home.footer.legal') }}</h2>
        <LocalizedLink to="privacy">{{ t('home.footer.privacy') }}</LocalizedLink>
        <LocalizedLink to="terms">{{ t('home.footer.terms') }}</LocalizedLink>
      </nav>

      <div class="mc-footer-language">
        <h2>{{ t('app.languageLabel') }}</h2>
        <ClientOnly>
          <LocaleSwitch side="top" />
          <!-- Keep localized destinations available to crawlers and visitors without JavaScript. -->
          <template #fallback>
            <LocaleSwitch variant="inline" short />
          </template>
        </ClientOnly>
      </div>
    </div>
  </footer>
</template>

<style scoped>
.mc-footer {
  margin-top: auto;
  background: var(--mc-mat);
  color: var(--mc-mat-text);
  font: 14px/1.4 var(--mc-font-ui);
  overflow-wrap: anywhere;
}

.mc-footer-inner {
  display: grid;
  grid-template-columns: 1.6fr 1.25fr 0.8fr 1fr 1fr;
  gap: 24px;
  max-width: 1440px;
  margin-inline: auto;
  padding: 32px 48px;
}

.mc-footer-brand-group {
  border-right: 1px solid var(--mc-mat-line);
  padding-right: 20px;
}

.mc-footer-brand {
  font: 700 clamp(28px, 2.6vw, 38px)/1 var(--mc-font-display);
  letter-spacing: -0.045em;
}

.mc-footer-by {
  margin-top: 6px;
  color: var(--mc-mat-muted);
  font-size: 13px;
  text-decoration: underline;
  text-underline-offset: 3px;
}

.mc-footer h2 {
  margin-bottom: 6px;
  color: var(--mc-mat-muted);
  font: 500 12px/1.4 var(--mc-font-mono);
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.mc-footer-inner > nav {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
}

.mc-footer a {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 32px;
}

.mc-footer-brand-group .mc-footer-brand {
  min-height: var(--mc-control-target);
}

.mc-footer-external {
  flex: none;
  width: 13px;
  height: 13px;
  color: var(--mc-mat-muted);
}

.mc-footer-language h2:only-child {
  display: none;
}

.mc-footer-language :deep(.locale-inline) {
  display: grid;
  grid-template-columns: repeat(2, var(--mc-control-target));
  gap: 0;
}

.mc-footer-language :deep(.locale-trigger) {
  min-height: 32px;
  padding: 0;
  text-align: left;
}

.mc-footer-language :deep(.locale-caret) {
  flex: none;
  rotate: 180deg;
}

.mc-footer a:hover,
.mc-footer-language :deep(.locale-trigger:hover),
.mc-footer-language :deep(.locale-inline-link:hover),
.mc-footer-language :deep(.locale-inline-link.is-active) {
  color: var(--mc-accent-on-mat);
}

.mc-footer a:focus-visible,
.mc-footer-language :deep(:focus-visible) {
  outline: 2px solid var(--mc-accent-on-mat);
  outline-offset: 3px;
  border-radius: 2px;
}

@media (max-width: 1024px) {
  .mc-footer-inner {
    gap: 16px;
    padding: 24px 28px;
  }
}

@media (max-width: 900px) {
  .mc-footer-inner {
    grid-template-columns: 1.25fr 0.8fr 1fr 1fr;
  }

  .mc-footer-brand-group {
    grid-column: 1 / -1;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 16px;
    padding: 0 0 12px;
    border-right: 0;
    border-bottom: 1px solid var(--mc-mat-line);
  }

  .mc-footer-by {
    margin-top: 0;
  }
}

@media (pointer: coarse), (max-width: 900px) {
  .mc-footer a,
  .mc-footer-language :deep(.locale-trigger) {
    min-height: var(--mc-control-target);
  }
}

@media (max-width: 640px) {
  .mc-footer-inner {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px 16px;
    padding: 16px 18px;
  }

  .mc-footer-brand-group {
    column-gap: 12px;
    padding-bottom: 4px;
  }

  .mc-footer-brand {
    width: 100%;
  }

  .mc-footer h2 {
    margin-bottom: 2px;
  }
}
</style>

<script setup lang="ts">
import { useI18n } from '~/composables/use_i18n'
import FanzinesLayout from '~/layouts/fanzines.vue'
import SeoHead from '~/components/seo_head.vue'
import SiteHeader from '~/components/site_header.vue'
import SiteFooter from '~/components/site_footer.vue'
import LocalizedLink from '~/components/localized_link.vue'

defineOptions({ layout: FanzinesLayout })

const { t } = useI18n()
const rows = ['devices', 'art', 'print', 'sharing', 'cost'] as const
</script>

<template>
  <SeoHead
    route="comparison"
    :title="t('comparison.seo.title')"
    :social-title="`${t('comparison.seo.title')} | Fanzines`"
    :description="t('comparison.seo.description')"
    :image-alt="t('home.seo.imageAlt')"
  />

  <a class="skip" href="#comparison">{{ t('home.skip') }}</a>
  <SiteHeader active="comparison" />
  <main id="comparison">
    <header>
      <div class="inner">
        <h1>{{ t('comparison.title') }}</h1>
        <p>{{ t('comparison.intro') }}</p>
        <p>{{ t('comparison.browser') }}</p>
      </div>
    </header>
    <div class="inner">
      <table>
        <caption>
          {{
            t('comparison.caption')
          }}
        </caption>
        <thead>
          <tr>
            <th scope="col">Electric Zine Maker</th>
            <th scope="col">Fanzines</th>
          </tr>
        </thead>
        <tbody v-for="row in rows" :key="row">
          <tr>
            <th colspan="2" scope="rowgroup">{{ t(`comparison.${row}.label`) }}</th>
          </tr>
          <tr>
            <td>{{ t(`comparison.${row}.electric`) }}</td>
            <td>{{ t(`comparison.${row}.fanzines`) }}</td>
          </tr>
        </tbody>
      </table>
      <p class="sources">
        <a href="https://alienmelon.itch.io/electric-zine-maker">Electric Zine Maker ↗</a>
        <a href="https://jeremyoduber.itch.io/js-zine">HTML5 Reader ↗</a>
        <LocalizedLink to="guide">{{ t('home.footer.guide') }}</LocalizedLink>
        <LocalizedLink to="pro">{{ t('home.footer.pro') }}</LocalizedLink>
      </p>
      <LocalizedLink class="cta" to="editor">{{ t('home.nav.editor') }} →</LocalizedLink>
    </div>
  </main>
  <SiteFooter />
</template>

<style scoped>
.skip {
  position: absolute;
  transform: translateY(-120%);
  background: var(--mc-bg);
  padding: 12px;
  z-index: 20;
}
.skip:focus {
  transform: none;
}
.inner {
  max-width: 980px;
  margin-inline: auto;
  padding: clamp(24px, 5vw, 56px) clamp(16px, 4vw, 48px);
  overflow-wrap: anywhere;
}
header {
  background: var(--mc-mat);
  color: var(--mc-mat-text);
}
h1 {
  font: 700 clamp(36px, 6vw, 68px)/1.02 var(--mc-font-display);
  letter-spacing: -0.04em;
  text-wrap: balance;
}
header p {
  margin-top: 16px;
  font: 400 clamp(17px, 2vw, 20px)/1.5 var(--mc-font-ui);
  max-width: 68ch;
}
table {
  border-collapse: collapse;
  table-layout: fixed;
  width: 100%;
  text-align: left;
  line-height: 1.5;
}
caption {
  text-align: left;
  font: 700 clamp(26px, 4vw, 36px)/1.1 var(--mc-font-display);
  margin-bottom: 24px;
}
thead th {
  font: 700 clamp(18px, 3vw, 24px)/1.15 var(--mc-font-display);
  border-bottom: 2px solid var(--mc-ink);
}
tbody th {
  background: var(--mc-surface);
  font: 500 14px/1.4 var(--mc-font-mono);
}
td,
th {
  padding: 12px clamp(8px, 2vw, 20px);
  vertical-align: top;
}
td + td {
  border-left: 1px solid var(--mc-line);
}
.sources {
  display: flex;
  flex-wrap: wrap;
  gap: 0 20px;
  padding-block: 16px;
  border-top: 1px solid var(--mc-line);
}
.sources a,
.cta {
  display: inline-flex;
  align-items: center;
  min-height: var(--mc-control-target);
}
.sources a {
  text-decoration: underline;
  text-underline-offset: 3px;
}
.cta {
  padding: 12px 20px;
  border-radius: 4px;
  font-weight: 600;
  background: var(--mc-accent);
}
.cta:hover {
  background: var(--mc-accent-hover);
}
</style>

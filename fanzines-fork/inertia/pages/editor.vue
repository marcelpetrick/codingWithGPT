<script setup lang="ts">
import '~/css/editor.css'
import { computed, defineAsyncComponent, onMounted, ref } from 'vue'
import { Head, usePage } from '@inertiajs/vue3'
import type { Data } from '@generated/data'
import { useI18n } from '~/composables/use_i18n'
import FanzinesLayout from '~/layouts/fanzines.vue'
import SeoHead from '~/components/seo_head.vue'
import LocalizedLink from '~/components/localized_link.vue'
import ClientOnly from '~/components/ui/client_only.vue'
import EditorBrand from '~/components/zine/editor_brand.vue'
import { firstCoverImageUrl } from '~/utils/cloud_asset_urls'
import { EDITOR_FONTS_STYLESHEET_HREF, ensureFontStylesheet } from '~/utils/zine_fonts'

defineOptions({ layout: FanzinesLayout })

const props = defineProps<{
  offlineStart?: boolean
  zine?: Data.Zine.Variants['forEditor']
}>()

const ZineEditor = defineAsyncComponent(() => import('~/components/zine/zine_editor.vue'))
const detached = ref(false)
const coverImage = computed(() => props.zine && firstCoverImageUrl(props.zine))

const { t } = useI18n()
const page = usePage()

onMounted(() => {
  if (props.offlineStart) return
  ensureFontStylesheet(EDITOR_FONTS_STYLESHEET_HREF, 'editor')
})
</script>

<template>
  <Head v-if="props.zine && !detached" :title="props.zine.displayTitle">
    <link v-if="coverImage" rel="preload" as="fetch" crossorigin="anonymous" :href="coverImage" />
    <meta name="robots" content="noindex, nofollow" />
  </Head>
  <SeoHead
    v-else
    route="editor"
    :title="t('editorPage.seo.title')"
    :social-title="`${t('editorPage.seo.title')} | Fanzines`"
    :description="t('editorPage.seo.description')"
    :image-alt="t('editorPage.seo.imageAlt')"
  />

  <main class="editor-page">
    <ClientOnly>
      <ZineEditor
        :key="
          props.zine
            ? `${props.zine.id}:${props.zine.version}`
            : `local:${page.props.user?.id ?? 'guest'}`
        "
        :initial-zine="props.zine"
        :offline-start="props.offlineStart"
        @detach="detached = true"
      />
      <template #fallback>
        <div>
          <header class="ed-topbar">
            <EditorBrand />
          </header>
          <section class="editor-loading">
            <p>{{ t('editorPage.seo.description') }} {{ t('editorPage.free') }}</p>
            <p class="editor-loading-meta">
              <span>{{ t('editorPage.loading') }}</span>
              <LocalizedLink to="home">{{ t('editorPage.howItWorks') }}</LocalizedLink>
            </p>
          </section>
        </div>
      </template>
    </ClientOnly>
  </main>
</template>

<style scoped>
.editor-page {
  min-width: 320px;
  min-height: 100dvh;
  background: var(--mc-mat);
  color: var(--mc-mat-text);
  font-family: var(--mc-font-ui);
}

.editor-loading {
  max-width: 40rem;
  padding: 24px 20px;
  color: var(--mc-mat-muted);
  font-size: 15px;
  line-height: 1.5;
}

.editor-loading-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 16px;
  margin-top: 12px;
  font-size: 14px;
}

.editor-loading-meta a {
  color: var(--mc-accent-on-mat);
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 3px;
}

.editor-loading-meta a:focus-visible {
  outline: 2px solid var(--mc-mat-text);
  outline-offset: 2px;
}

@media (max-width: 1023.98px) {
  .editor-loading {
    padding: 16px 12px;
  }
}
</style>

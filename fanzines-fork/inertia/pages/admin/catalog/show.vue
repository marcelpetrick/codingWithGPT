<script setup lang="ts">
import '~/css/editor.css'
import { onBeforeMount, ref, shallowRef, watch } from 'vue'
import { client } from '~/client'
import { Head } from '@inertiajs/vue3'
import { Link } from '@adonisjs/inertia/vue'
import type { Data } from '@generated/data'
import FanzinesLayout from '~/layouts/fanzines.vue'
import ClientOnly from '~/components/ui/client_only.vue'
import Icon from '~/components/ui/icon.vue'
import ZineReaderPreview from '~/components/zine/zine_reader_preview.vue'
import { useI18n } from '~/composables/use_i18n'
import { useReaderDocument } from '~/composables/use_reader_document'
import { useReaderViewport } from '~/composables/use_reader_viewport'
import { retainFonts } from '~/composables/use_zine_store'
import type { LoadedFont } from '~/types/fanzine_file'
import { loadDraftFonts } from '~/utils/bundled_fonts'

defineOptions({ layout: FanzinesLayout, inheritAttrs: false })
const props = defineProps<{ zine: Data.Zine.Variants['forAdminReader'] }>()
const { t } = useI18n()
const { hydrated, elementsByPage, pageStyles } = useReaderDocument(() => props.zine)
const { isCompactLayout: singlePage } = useReaderViewport(() =>
  Object.values(hydrated.value.elements)
)
const fonts = shallowRef<LoadedFont[]>()
const failed = ref(false)
const attempt = ref(0)

onBeforeMount(() => {
  watch(
    [() => props.zine, attempt],
    async ([zine], _, onCleanup) => {
      failed.value = false
      fonts.value = undefined
      if (zine.document.schemaVersion !== 2) {
        fonts.value = []
        return
      }

      let active = true
      onCleanup(() => {
        active = false
      })
      try {
        const faces = await loadDraftFonts(
          zine.document.fonts,
          (sha256) => client.urlFor('admin_zine_fonts.show', { zine_id: zine.id, sha256 }),
          () => active
        )
        if (!active) return
        onCleanup(retainFonts(faces))
        fonts.value = faces
      } catch {
        if (active) failed.value = true
      }
    },
    { immediate: true }
  )
})
</script>

<template>
  <Head :title="t('admin.catalog.preview')">
    <meta name="robots" content="noindex, nofollow" />
  </Head>
  <main class="admin-reader">
    <header>
      <Link route="admin_zines.index">
        <Icon name="i-lucide-arrow-left" aria-hidden="true" />
        {{ t('zines.quota.fanzines') }}
      </Link>
      <div>
        <h1>{{ zine.title }}</h1>
        <p>{{ t('admin.catalog.preview') }}</p>
      </div>
    </header>
    <ClientOnly>
      <section v-if="failed">
        <p role="alert">{{ t('zines.recovery.fontLoad') }}</p>
        <button type="button" class="ed-btn-primary" @click="attempt++">
          {{ t('zines.recovery.retry') }}
        </button>
      </section>
      <p v-else-if="!fonts" role="status">{{ t('reader.loading') }}</p>
      <ZineReaderPreview
        v-else
        readonly
        :fonts="fonts"
        :single-page="singlePage"
        :elements-by-page="elementsByPage"
        :page-styles="pageStyles"
      />
    </ClientOnly>
  </main>
</template>

<style scoped>
.admin-reader {
  display: flex;
  height: 100dvh;
  min-height: 380px;
  flex-direction: column;
  background: var(--mc-mat);
  color: var(--mc-mat-text);
  padding: 0 16px 12px;
}
header,
header a {
  display: flex;
  align-items: center;
  gap: 16px;
}
header {
  padding-block: 12px;
  border-bottom: 1px solid var(--mc-mat-line);
}
header a {
  gap: 6px;
  min-height: 44px;
  font-size: 14px;
}
header a:hover {
  text-decoration: underline;
}
header svg {
  width: 16px;
}
header div {
  min-width: 0;
}
h1 {
  font: 700 20px var(--mc-font-display);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
p {
  color: var(--mc-mat-text);
  font-size: 13px;
}
@media (max-width: 700px) {
  .admin-reader {
    padding: 0;
  }
  header {
    padding: 8px 12px;
  }
}
</style>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '~/composables/use_i18n'
import { usePageLayouts } from '~/composables/use_page_layouts'
import { useZineTemplates } from '~/composables/use_zine_templates'
import { ZINE_TEMPLATES, getTemplatePageStyles, type ZineTemplateId } from '~/utils/zine_templates'
import LayoutPreview from '~/components/zine/layout_preview.vue'

// Whole-zine 8-page starters rendered inside the templates modal.
// One click fills all 8 pages on an empty zine, or asks confirmation when content exists.
const emit = defineEmits<{ select: [templateId: ZineTemplateId] }>()

const { t } = useI18n()
const { buildLayout } = usePageLayouts()
const { templateName, templateTagline } = useZineTemplates()

const starters = computed(() =>
  ZINE_TEMPLATES.map((template) => {
    const pageStyles = getTemplatePageStyles(template)
    return {
      id: template.id,
      name: templateName(template.id),
      tagline: templateTagline(template.id),
      coverBackground: pageStyles['front-cover'].backgroundColor,
      coverTexture: pageStyles['front-cover'].texture,
      firstPageBackground: pageStyles.p1.backgroundColor,
      firstPageTexture: pageStyles.p1.texture,
      coverElements: buildLayout(template.pages['front-cover']),
      firstPageElements: buildLayout(template.pages.p1),
    }
  })
)

function choose(templateId: ZineTemplateId) {
  emit('select', templateId)
}
</script>

<template>
  <ul class="grid">
    <li v-for="starter in starters" :key="starter.id">
      <button
        type="button"
        class="card"
        :aria-label="t('editor.starters.apply', { template: starter.name })"
        :title="starter.name"
        @click="choose(starter.id)"
      >
        <span class="spread" aria-hidden="true">
          <span class="sheet">
            <LayoutPreview
              :elements="starter.coverElements"
              :background-color="starter.coverBackground"
              :texture="starter.coverTexture"
            />
          </span>
          <span class="sheet">
            <LayoutPreview
              :elements="starter.firstPageElements"
              :background-color="starter.firstPageBackground"
              :texture="starter.firstPageTexture"
            />
          </span>
        </span>
        <span class="card-name">{{ starter.name }}</span>
        <span class="card-tagline">{{ starter.tagline }}</span>
      </button>
    </li>
  </ul>
</template>

<style scoped>
.grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 18px 14px;
  margin: 0;
  padding: 0;
  list-style: none;
}

@media (max-width: 639.98px) {
  .grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 14px 10px;
  }
}

.card {
  display: flex;
  width: 100%;
  flex-direction: column;
  gap: 4px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--mc-ink);
  text-align: left;
}

.spread {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  overflow: hidden;
  border: 1px solid var(--mc-line);
  border-radius: 4px;
  background: #ffffff;
  transition:
    border-color 160ms ease,
    box-shadow 160ms ease;
}

.card:hover .spread {
  border-color: var(--mc-ink);
  box-shadow: 0 4px 12px rgb(21 23 22 / 10%);
}

.sheet {
  display: block;
  aspect-ratio: 74.25 / 105;
  overflow: hidden;
}

.sheet + .sheet {
  border-left: 1px solid var(--mc-line);
}

.card-name {
  margin-top: 2px;
  font-size: 12px;
  font-weight: 600;
  line-height: 15px;
}

.card-tagline {
  color: var(--mc-muted);
  font-size: 11px;
  line-height: 14px;
}
</style>

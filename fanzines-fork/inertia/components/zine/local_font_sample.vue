<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from '~/composables/use_i18n'

const props = defineProps<{ file: File; text: string }>()
const { t } = useI18n()
const sample = ref<HTMLElement>()
const visible = ref(false)
const loaded = ref(false)
const failed = ref(false)
const family = 'preview-' + crypto.randomUUID()

// Keep only the faces in view registered, even when reviewing a large family.
onMounted(() => {
  const observer = new IntersectionObserver(([entry]) => {
    visible.value = entry.isIntersecting
  })
  observer.observe(sample.value!)
  onBeforeUnmount(() => observer.disconnect())
})

watch(visible, async (active, _, cleanup) => {
  if (!active) return
  const url = URL.createObjectURL(props.file)
  const face = new FontFace(family, `url("${url}")`)
  let cancelled = false
  cleanup(() => {
    cancelled = true
    loaded.value = false
    document.fonts.delete(face)
    URL.revokeObjectURL(url)
  })
  failed.value = false
  try {
    await face.load()
    if (cancelled) return
    document.fonts.add(face)
    loaded.value = true
  } catch {
    if (!cancelled) failed.value = true
  }
})
</script>

<template>
  <p ref="sample">
    <small v-if="failed">{{ t('editor.myFonts.failed') }}</small>
    <span v-else :style="{ fontFamily: family, visibility: loaded ? 'visible' : 'hidden' }">{{
      text
    }}</span>
  </p>
</template>

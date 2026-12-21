<script setup lang="ts">
import { ref } from 'vue'
import { useDialog } from '~/composables/use_dialog'

const open = defineModel<boolean>('open', { required: true })

defineProps<{
  title: string
  description?: string
  keepTextOpen?: boolean
  overlayClass?: string
  contentClass?: string
}>()

const contentRef = ref<HTMLElement | null>(null)
const { id } = useDialog(open, contentRef)
</script>

<template>
  <Teleport v-if="open" to="body">
    <div class="ui-modal-root">
      <div class="ui-modal-overlay" :class="overlayClass" @click="open = false" />
      <div
        ref="contentRef"
        :data-text-edit-keep-open="keepTextOpen || undefined"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="`${id}-title`"
        :aria-describedby="description ? `${id}-desc` : undefined"
        tabindex="-1"
        class="ui-modal-content"
        :class="contentClass"
      >
        <h2 :id="`${id}-title`" class="sr-only">{{ title }}</h2>
        <p v-if="description" :id="`${id}-desc`" class="sr-only">{{ description }}</p>
        <slot />
      </div>
    </div>
  </Teleport>
</template>

<style>
.ui-modal-root {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: grid;
  place-items: center;
  padding: 16px;
}

.ui-modal-overlay {
  position: fixed;
  inset: 0;
}

.ui-modal-content {
  position: relative;
  z-index: 1;
  outline: none;
}
</style>

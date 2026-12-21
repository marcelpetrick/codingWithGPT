<script setup lang="ts">
import { ref } from 'vue'
import { useDialog } from '~/composables/use_dialog'

const open = defineModel<boolean>('open', { required: true })

defineProps<{
  title: string
  description?: string
  keepTextOpen?: boolean
  keepMounted?: boolean
  overlayClass?: string
  contentClass?: string
}>()

const contentRef = ref<HTMLElement | null>(null)
const { id } = useDialog(open, contentRef)
</script>

<template>
  <Teleport v-if="open || keepMounted" to="body">
    <div v-show="open" class="ui-drawer-root" :data-text-edit-keep-open="keepTextOpen || undefined">
      <div class="ui-drawer-overlay" :class="overlayClass" @click="open = false" />
      <div
        ref="contentRef"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="`${id}-title`"
        :aria-describedby="description ? `${id}-desc` : undefined"
        tabindex="-1"
        class="ui-drawer-content"
        :class="contentClass"
      >
        <div class="ui-drawer-handle" aria-hidden="true" />
        <h2 :id="`${id}-title`" class="sr-only">{{ title }}</h2>
        <p v-if="description" :id="`${id}-desc`" class="sr-only">{{ description }}</p>
        <div class="ui-drawer-body">
          <slot />
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style>
.ui-drawer-root {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: flex;
  align-items: flex-end;
  justify-content: center;
}

.ui-drawer-overlay {
  position: fixed;
  inset: 0;
}

.ui-drawer-content {
  position: relative;
  z-index: 1;
  display: flex;
  width: 100%;
  max-height: 88dvh;
  flex-direction: column;
  outline: none;
}

.ui-drawer-handle {
  width: 44px;
  height: 4px;
  margin: 10px auto 4px;
  flex: none;
  background: rgb(11 10 9 / 25%);
}

.ui-drawer-body {
  overflow-y: auto;
  padding: 12px 16px 24px;
  scrollbar-width: thin;
  scrollbar-color: rgb(21 23 22 / 22%) transparent;
}
</style>

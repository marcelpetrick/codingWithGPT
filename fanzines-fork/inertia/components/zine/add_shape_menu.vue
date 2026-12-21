<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '~/composables/use_i18n'
import { SHAPE_KINDS, type ShapeKind } from '~/types/zine'
import DropdownMenu, { type DropdownItem } from '~/components/ui/dropdown_menu.vue'

// "+ Shape": the trigger is the slot, so the top bar and the mobile bar keep their own
// button. The menu opens toward the canvas.
const props = defineProps<{ side?: 'top' | 'bottom' }>()
const emit = defineEmits<{ add: [kind: ShapeKind] }>()

const SHAPE_ICONS: Record<ShapeKind, string> = {
  rect: 'i-lucide-square',
  circle: 'i-lucide-circle',
  line: 'i-lucide-minus',
}

const { t } = useI18n()

const items = computed<DropdownItem[]>(() =>
  SHAPE_KINDS.map((kind) => ({
    label: t(`editor.shapes.${kind}`),
    icon: SHAPE_ICONS[kind],
    onSelect: () => emit('add', kind),
  }))
)
</script>

<template>
  <DropdownMenu :items="items" :side="props.side ?? 'bottom'">
    <slot />
  </DropdownMenu>
</template>

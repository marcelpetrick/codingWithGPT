<script setup lang="ts">
import { computed, useTemplateRef, watch } from 'vue'
import { usePage } from '@inertiajs/vue3'
import { useI18n } from '~/composables/use_i18n'
import { useAuthPlan } from '~/composables/use_auth_plan'
import { COMPONENT_TO_LOCALIZED_TARGET } from '~/composables/use_localized_route'
import DropdownMenu from '~/components/ui/dropdown_menu.vue'
import LocalizedLink from '~/components/localized_link.vue'
import Icon from '~/components/ui/icon.vue'

const props = withDefaults(
  defineProps<{
    preserveEditor?: boolean
    short?: boolean
    zineId?: number
    disabled?: boolean
    side?: 'top' | 'bottom'
    variant?: 'dropdown' | 'inline' | 'menu'
  }>(),
  {
    short: false,
    zineId: undefined,
    disabled: false,
    side: 'bottom',
    variant: 'dropdown',
  }
)

const emit = defineEmits<{ select: [] }>()
const { locale, locales, currentLocale, t } = useI18n()
const page = usePage()
const authPlan = useAuthPlan()
const dropdownRef = useTemplateRef('dropdownRef')

watch(
  () => props.disabled,
  (isDisabled) => {
    if (isDisabled) dropdownRef.value?.close()
  }
)

const currentTarget = computed(() => {
  if (page.component === 'editor') return props.zineId === undefined ? 'editor' : 'zineEdit'
  return (
    COMPONENT_TO_LOCALIZED_TARGET[page.component as keyof typeof COMPONENT_TO_LOCALIZED_TARGET] ??
    null
  )
})

const currentQuery = computed(() => {
  if (currentTarget.value === 'support') {
    const { searchParams } = new URL(page.url, import.meta.url)
    return Object.fromEntries(
      [...searchParams].filter(
        ([key, value]) =>
          (key === 'topic' &&
            ['export', 'save', 'billing', 'bug', 'idea', 'other'].includes(value)) ||
          (key === 'from' && ['editor', 'pro', 'footer'].includes(value))
      )
    )
  }

  if (currentTarget.value !== 'zines') return authPlan.value

  // Keep the library view without replaying a checkout return.
  const { searchParams } = new URL(page.url, import.meta.url)
  return Object.fromEntries(
    [...searchParams].filter(([key]) => key === 'page' || key === 'perPage')
  )
})

const triggerLabel = computed(() => {
  if (!currentLocale.value) return ''
  return props.short ? currentLocale.value.shortName : currentLocale.value.name
})

const triggerAriaLabel = computed(() => {
  const name = currentLocale.value?.name
  return name ? `${t('app.languageLabel')}: ${name}` : t('app.languageLabel')
})

function linkAttrs(item: { code: string; language: string }) {
  return {
    'preserveState':
      currentTarget.value === 'templates' ||
      (currentTarget.value === 'editor' && props.preserveEditor),
    'role': props.variant === 'inline' ? undefined : 'menuitem',
    'hreflang': item.language,
    'lang': item.language,
    'aria-current': item.code === locale.value ? 'page' : undefined,
  }
}
</script>

<template>
  <component
    :is="variant === 'inline' ? 'nav' : 'div'"
    v-if="currentLocale && currentTarget && variant !== 'dropdown'"
    :role="variant === 'menu' ? 'group' : undefined"
    :class="{ 'locale-inline': variant === 'inline' }"
    :aria-label="t('app.languageLabel')"
  >
    <p v-if="variant === 'menu'" class="locale-label">{{ t('app.languageLabel') }}</p>
    <template v-for="item in locales" :key="item.code">
      <button
        v-if="variant === 'menu' && disabled"
        type="button"
        class="ui-dropdown-item"
        disabled
        role="menuitem"
        :lang="item.language"
      >
        {{ props.short ? item.shortName : item.name }}
      </button>
      <LocalizedLink
        v-else
        :to="currentTarget"
        :zine-id="zineId"
        :qs="currentQuery"
        :locale="item.code"
        :class="[
          variant === 'menu' ? 'ui-dropdown-item' : 'locale-inline-link',
          { 'is-active': item.code === locale },
        ]"
        v-bind="linkAttrs(item)"
        @click="emit('select')"
      >
        <span>{{ props.short ? item.shortName : item.name }}</span>
        <Icon
          v-if="variant === 'menu' && item.code === locale"
          name="i-lucide-check"
          class="ui-dropdown-check"
          aria-hidden="true"
        />
      </LocalizedLink>
    </template>
  </component>

  <DropdownMenu v-else-if="currentLocale && currentTarget" ref="dropdownRef" :side="side">
    <button
      type="button"
      class="locale-trigger"
      :disabled="disabled"
      :aria-label="triggerAriaLabel"
      :title="props.short ? currentLocale.name : undefined"
    >
      <span>{{ triggerLabel }}</span>
      <Icon name="i-lucide-chevron-down" class="locale-caret" aria-hidden="true" />
    </button>

    <template #menu="{ close }">
      <LocalizedLink
        v-for="item in locales"
        :key="item.code"
        :to="currentTarget"
        :zine-id="zineId"
        :qs="currentQuery"
        :locale="item.code"
        class="ui-dropdown-item"
        :class="{ 'is-active': item.code === locale }"
        v-bind="linkAttrs(item)"
        @click="close"
      >
        <span>{{ item.name }}</span>
        <Icon
          v-if="item.code === locale"
          name="i-lucide-check"
          class="ui-dropdown-check"
          aria-hidden="true"
        />
      </LocalizedLink>
    </template>
  </DropdownMenu>
</template>

<style scoped>
.locale-trigger {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: var(--mc-control-target);
  min-height: var(--mc-control-target);
  gap: 4px;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  cursor: pointer;
  transition: color 180ms ease;
}

.locale-trigger:disabled {
  opacity: 0.5;
  cursor: default;
}

.locale-trigger:disabled > * {
  pointer-events: none;
}

.locale-trigger:enabled:hover {
  color: var(--mc-ink);
}

.locale-trigger:focus-visible {
  outline: 2px solid var(--mc-accent);
  outline-offset: 3px;
  border-radius: 2px;
}

.locale-caret {
  width: 14px;
  height: 14px;
}

.locale-label {
  margin: 0;
  padding: 10px 10px 0;
  border-top: 1px solid var(--mc-line);
  color: var(--mc-muted);
  font-size: 13px;
}

.locale-inline {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 14px;
}

.locale-inline-link {
  display: inline-flex;
  min-height: var(--mc-control-target);
  align-items: center;
  color: inherit;
  transition: color 160ms ease;
}

.locale-inline-link:hover {
  color: var(--mc-ink);
}

.locale-inline-link.is-active {
  color: var(--mc-ink);
  font-weight: 600;
}

.locale-inline-link:focus-visible {
  outline: 2px solid var(--mc-accent);
  outline-offset: 3px;
  border-radius: 2px;
}

@media (max-width: 760px) {
  .locale-trigger {
    padding-inline: 6px;
  }

  .locale-inline {
    gap: 2px 14px;
  }
}
</style>

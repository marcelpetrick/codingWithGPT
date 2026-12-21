<script setup lang="ts">
import { useI18n } from '~/composables/use_i18n'
import ClientOnly from '~/components/ui/client_only.vue'
import Icon from '~/components/ui/icon.vue'
import { useZineToast, type ZineToastAction } from '~/composables/use_zine_toast'

const { toasts, remove } = useZineToast()
const { t } = useI18n()

async function runAction(toastId: number, action: ZineToastAction) {
  await action.onClick()
  remove(toastId)
}
</script>

<template>
  <ClientOnly>
    <Teleport v-if="toasts.length > 0" to="body">
      <div class="zine-toaster" aria-live="polite">
        <div
          v-for="item in toasts"
          :key="item.id"
          class="zine-toast"
          :class="{ 'is-error': item.color === 'error', 'is-warning': item.color === 'warning' }"
          :role="item.color === 'error' ? 'alert' : 'status'"
        >
          <div class="zine-toast-body">
            <p class="zine-toast-title">
              <Icon
                v-if="item.color === 'warning'"
                name="i-lucide-triangle-alert"
                aria-hidden="true"
              />
              {{ item.title }}
            </p>
            <p v-if="item.description" class="zine-toast-desc">{{ item.description }}</p>
            <div v-if="item.actions?.length" class="zine-toast-actions">
              <button
                v-for="action in item.actions"
                :key="action.label"
                type="button"
                class="zine-toast-action"
                @click="runAction(item.id, action)"
              >
                <Icon v-if="action.icon" :name="action.icon" aria-hidden="true" />
                <span>{{ action.label }}</span>
              </button>
            </div>
          </div>
          <button
            type="button"
            class="zine-toast-close"
            :aria-label="t('editor.ready.close')"
            @click="remove(item.id)"
          >
            <Icon name="i-lucide-x" aria-hidden="true" />
          </button>
        </div>
      </div>
    </Teleport>
  </ClientOnly>
</template>

<style scoped>
.zine-toaster {
  position: fixed;
  right: 16px;
  bottom: 20px;
  z-index: 70;
  display: flex;
  width: min(320px, calc(100vw - 32px));
  max-height: calc(100dvh - 40px);
  flex-direction: column;
  gap: 10px;
  overflow-y: auto;
  overscroll-behavior: contain;
  filter: drop-shadow(0 4px 10px rgb(21 23 22 / 14%));
  font-family: var(--mc-font-ui);
}

.zine-toast {
  display: flex;
  flex: none;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 8px 14px 16px;
  overflow-wrap: anywhere;
  border: 1px solid var(--mc-line);
  border-left: 3px solid var(--mc-mat);
  border-radius: 6px;
  background: var(--mc-bg);
  color: var(--mc-ink);
}

.zine-toast.is-warning {
  border-left-color: var(--mc-accent);
}

.zine-toast.is-error {
  border-color: rgb(232 97 47 / 35%);
  border-left: 3px solid var(--mc-accent);
  background: var(--mc-ink);
  color: #ffffff;
}

.zine-toast.is-error .zine-toast-title,
.zine-toast.is-error .zine-toast-close:hover {
  color: #ffffff;
}

.zine-toast.is-error .zine-toast-desc,
.zine-toast.is-error .zine-toast-close {
  color: var(--mc-mat-muted);
}

.zine-toast-body {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
}

.zine-toast-title {
  margin: 0;
  color: var(--mc-ink);
  font-size: 14px;
  font-weight: 600;
  line-height: 1.35;
}

.zine-toast-title .iconify {
  display: inline-block;
  width: 16px;
  height: 16px;
  margin-right: 4px;
  vertical-align: text-bottom;
}

.zine-toast-desc {
  margin: 6px 0 0;
  color: var(--mc-muted);
  font-size: 13px;
  line-height: 1.45;
}

.zine-toast-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 10px;
}

.zine-toast-action {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: var(--mc-control-target);
  padding: 6px 10px;
  border: 1px solid var(--mc-muted);
  border-radius: 4px;
  background: var(--mc-surface);
  color: var(--mc-ink);
  font-size: 13px;
  font-weight: 600;
  line-height: 16px;
  cursor: pointer;
  transition:
    background 140ms ease,
    border-color 140ms ease;
}

.zine-toast-action:hover {
  border-color: var(--mc-ink);
  background: var(--mc-ink);
  color: #ffffff;
}

.zine-toast-action .iconify {
  width: 14px;
  height: 14px;
}

.zine-toast-close {
  display: grid;
  flex: none;
  width: var(--mc-control-target);
  height: var(--mc-control-target);
  margin-top: -6px;
  place-items: center;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--mc-muted);
  cursor: pointer;
}

.zine-toast-close:hover {
  background: color-mix(in srgb, currentColor 10%, transparent);
  color: var(--mc-ink);
}

.zine-toast-close .iconify {
  width: 16px;
  height: 16px;
}

.zine-toast :focus-visible {
  outline: 2px solid var(--mc-ink);
  outline-offset: 2px;
}

.zine-toast.is-error :focus-visible {
  outline-color: #ffffff;
}

@media (prefers-reduced-motion: reduce) {
  .zine-toast * {
    transition-duration: 0ms !important;
  }
}
</style>

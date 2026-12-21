<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Survey } from 'posthog-js'
import Icon from '~/components/ui/icon.vue'
import { useI18n } from '~/composables/use_i18n'

const props = defineProps<{ prompt: Survey }>()
const emit = defineEmits<{ dismiss: []; answer: [value: string | number] }>()
const { t, locale } = useI18n()
const answer = ref('')
const choices = computed(() => {
  const base = props.prompt.questions[0]
  return base.type === 'single_choice' ? base.choices : []
})
const question = computed(() => {
  const base = props.prompt.questions[0]
  return { ...base, ...base.translations?.[locale.value] }
})
</script>

<template>
  <aside
    class="creator-survey"
    aria-live="polite"
    :aria-label="question.question"
    @keydown.stop
    @keydown.esc="emit('dismiss')"
  >
    <details>
      <summary>{{ question.question }}</summary>
      <div v-if="question.type === 'rating'" class="answers">
        <span>{{ question.lowerBoundLabel }}</span>
        <button
          v-for="rating in question.scale"
          :key="rating"
          type="button"
          class="ed-btn-outline"
          @click="emit('answer', rating)"
        >
          {{ rating }}
        </button>
        <span>{{ question.upperBoundLabel }}</span>
      </div>
      <div v-else-if="question.type === 'single_choice'" class="answers">
        <button
          v-for="(label, index) in question.choices"
          :key="label"
          type="button"
          class="ed-btn-outline"
          @click="emit('answer', choices[index])"
        >
          {{ label }}
        </button>
      </div>
      <form v-else class="answers" @submit.prevent="emit('answer', answer.trim())">
        <label
          >{{ question.description }}
          <textarea
            v-model="answer"
            :aria-label="question.question"
            rows="2"
            maxlength="400"
            autocomplete="off"
          />
        </label>
        <button class="ed-btn-primary is-small" type="submit" :disabled="!answer.trim()">
          {{ question.buttonText }}
        </button>
      </form>
    </details>
    <button
      type="button"
      class="ed-btn-outline"
      :aria-label="t('zines.actions.close')"
      @click="emit('dismiss')"
    >
      <Icon name="i-lucide-x" aria-hidden="true" />
    </button>
  </aside>
</template>

<style scoped>
.creator-survey {
  display: flex;
  flex: none;
  align-items: flex-start;
  gap: 12px;
  max-height: 36dvh;
  overflow-y: auto;
  padding: 6px 16px;
  border-bottom: 1px solid var(--mc-line);
  background: var(--mc-bg);
}
details {
  flex: 1;
  min-width: 0;
}
summary {
  cursor: pointer;
  font-weight: 600;
  padding-block: 8px;
}
.answers {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  padding: 4px 0;
}
label {
  flex: 1;
  min-width: min(240px, 100%);
}
textarea {
  display: block;
  width: 100%;
  margin-top: 4px;
  padding: 6px;
  border: 1px solid var(--mc-line);
  border-radius: 6px;
  font-size: 16px;
}
</style>

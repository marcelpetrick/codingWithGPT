import { usePage } from '@inertiajs/vue3'
import type { PostHog, Survey } from 'posthog-js'
import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue'
import { withPostHog } from '~/utils/zine_analytics_client'

// Only these one-question API surveys can run in the editor. Order is priority.
const ids = {
  pro: '01a26b75-0d22-0000-f48c-9a84bb4f7a68',
  publish: '01a26b74-ff59-0000-a10b-e1e1dce6b3a9',
  export: '01a26b74-c808-0000-40dd-c01a7fa0c499',
  start: '01a26b74-f0b4-0000-0434-fdd51c61881e',
  returning: '01a26b75-1a60-0000-4c61-acc921759f83',
  use: '01a26b75-2823-0000-65fe-aa05bb873569',
}
type Opportunity = keyof typeof ids

// These survey guards last across Inertia visits and reset on reload.
let shown = false
let exported = false

function eligible(
  survey: Survey & { archived?: boolean },
  flags: string[],
  kind: Opportunity,
  locale: string
) {
  if (
    survey?.id !== ids[kind] ||
    survey.archived ||
    survey.type !== 'api' ||
    survey.schedule !== 'once' ||
    !survey.start_date ||
    !(Date.parse(survey.start_date) <= Date.now()) ||
    survey.end_date ||
    survey.questions?.length !== 1 ||
    !survey.questions[0]?.id
  )
    return false

  const question = survey.questions[0]
  const translation = question.translations?.[locale]
  if (locale !== 'en' && !translation?.question) return false
  if (kind === 'export') {
    if (question.type !== 'rating' || question.scale !== 5) return false
  } else if (kind === 'use') {
    if (question.type !== 'single_choice' || !question.choices?.length) return false
    if (locale !== 'en' && translation?.choices?.length !== question.choices.length) return false
  } else if (question.type !== 'open') return false

  const keys = survey.feature_flag_keys ?? []
  if (!Array.isArray(keys)) return false
  const internal =
    survey.internal_targeting_flag_key ??
    keys.find((f) => f?.key === 'internal_targeting_flag_key')?.value
  const audience =
    survey.targeting_flag_key ?? keys.find((f) => f?.key === 'targeting_flag_key')?.value
  if (!internal || (kind === 'use' && !audience)) return false
  return [internal, audience, survey.linked_flag_key, ...keys.map((f) => f?.value)].every(
    (key) => !key || flags.includes(key)
  )
}

export function useCreatorSurveys(blocked: () => boolean, atLimit: () => boolean) {
  const page = usePage()
  const config = page.props.posthog
  const owner = page.props.user?.id
  const prompt = shallowRef<Survey>()
  const definitions = shallowRef<Survey[]>([])
  const flags = shallowRef<string[]>([])
  const opportunities = ref(new Set<Opportunity>())
  const activity = ref(0)
  const hidden = ref(false)
  const held = ref(false)
  let returning = false
  let client: PostHog | undefined
  let unsubscribe: (() => void) | undefined
  const lifetime = new AbortController()

  function open(fresh: boolean, another: boolean) {
    if (shown || !config?.creatorSurveys || lifetime.signal.aborted) return
    if (
      config.captureTestEvents
        ? config.projectToken !== 'phc_test'
        : location.origin !== 'https://fanzines.app'
    )
      return

    returning = another
    if (fresh) opportunities.value.add('start')
    const options = { signal: lifetime.signal, capture: true }
    document.addEventListener(
      'visibilitychange',
      () => {
        hidden.value = document.hidden
        held.value = false
      },
      options
    )
    hidden.value = document.hidden
    for (const event of [
      'pointerdown',
      'pointerup',
      'pointercancel',
      'keydown',
      'input',
      'wheel',
    ]) {
      document.addEventListener(
        event,
        () => {
          if (event.startsWith('pointer')) held.value = event === 'pointerdown'
          activity.value++
        },
        options
      )
    }
    withPostHog((posthog) => {
      if (lifetime.signal.aborted || posthog.has_opted_out_capturing()) return
      client = posthog
      // The SDK renderer persists seenSurvey_* in local storage.
      // Use the headless endpoint and require the survey's actual targeting flags.
      unsubscribe = posthog.onFeatureFlags((enabled, _, context) => {
        flags.value = context?.errorsLoading ? [] : enabled
      })
      const token = encodeURIComponent(config.projectToken)
      void fetch(`${config.host}/api/surveys/?token=${token}`, {
        signal: lifetime.signal,
        cache: 'no-store',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
      })
        .then(async (response) => {
          if (!response.ok) return
          const data = await response.json()
          if (Array.isArray(data.surveys)) definitions.value = data.surveys
        })
        .catch(() => {}) // Offline editing and blocked analytics must keep working.
    })
  }

  function capture(
    event: 'survey shown' | 'survey dismissed' | 'survey sent',
    answer?: string | number
  ) {
    const survey = prompt.value
    if (
      !config ||
      !client ||
      !survey ||
      page.props.user?.id !== owner ||
      client.has_opted_out_capturing()
    )
      return
    const { id, question } = survey.questions[0]
    const iteration = survey.current_iteration
    const suffix = iteration ? `/${iteration}` : ''
    const kind = event === 'survey sent' ? 'responded' : 'dismissed'
    const properties =
      event === 'survey shown'
        ? { $survey_last_seen_date: new Date().toISOString() }
        : { [`$survey_${kind}/${survey.id}${suffix}`]: true }
    // Even with disable_surveys, SDK capture of these names writes to localStorage.
    // Send only the survey contract and the current PostHog identity.
    const propertiesForEvent = {
      $host: location.hostname,
      $survey_id: survey.id,
      $survey_iteration: iteration,
      locale: page.props.locale,
      ...(owner ? { $set: properties } : { $process_person_profile: false }),
      ...(answer !== undefined
        ? {
            $survey_submission_id: crypto.randomUUID(),
            $survey_completed: true,
            $survey_questions: [{ id, question }],
            [`$survey_response_${id}`]: answer,
          }
        : {}),
    }
    void fetch(`${config.host}/i/v0/e/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      keepalive: true,
      body: JSON.stringify({
        api_key: config.projectToken,
        distinct_id: client.get_distinct_id(),
        event,
        properties: propertiesForEvent,
      }),
    }).catch(() => {})
  }

  function dismiss() {
    capture('survey dismissed')
    prompt.value = undefined
  }

  const candidate = computed(() => {
    if (!definitions.value.length || page.props.user?.id !== owner) return null
    for (const kind of Object.keys(ids) as Opportunity[]) {
      if (kind === 'pro' ? !atLimit() : !opportunities.value.has(kind)) continue
      const survey = definitions.value.find((s) =>
        eligible(s, flags.value, kind, page.props.locale)
      )
      if (survey) return { kind, survey }
    }
    return null
  })

  // Only reset the quiet period on interaction. Recheck targeting when flags change.
  watch(
    [candidate, activity, hidden, held, () => Boolean(definitions.value.length) && blocked()],
    ([next, , background, dragging, busy], _, onCleanup) => {
      // Only Close and Escape are dismissals. A background save or toast
      // delays a new invitation but must not discard an answer in progress.
      if (prompt.value && next?.survey.id !== prompt.value.id) prompt.value = undefined
      if (!next || shown || busy || background || dragging) return

      const { kind, survey } = next
      const delay =
        kind === 'start' ? 180_000 : kind === 'returning' || kind === 'use' ? 45_000 : 2_000
      const timer = window.setTimeout(() => {
        if (
          shown ||
          document.hidden ||
          document.querySelector('[role="dialog"], [role="menu"], [role="listbox"]') ||
          document.activeElement?.matches('input, textarea, [contenteditable="true"]')
        )
          return
        shown = true
        prompt.value = survey
        capture('survey shown')
      }, delay)
      onCleanup(() => window.clearTimeout(timer))
    }
  )

  onScopeDispose(() => {
    lifetime.abort()
    unsubscribe?.()
  })

  return {
    open,
    prompt,
    dismiss,
    // Loading a starter or importing a project leaves the blank state, too.
    started() {
      opportunities.value.delete('start')
    },
    firstEdit() {
      if (returning) opportunities.value.add('returning')
      opportunities.value.add('use')
    },
    exported() {
      if (exported) return
      exported = true
      opportunities.value.add('export')
    },
    published() {
      opportunities.value.add('publish')
    },
    answer(value: string | number) {
      capture('survey sent', value)
      prompt.value = undefined
    },
  }
}

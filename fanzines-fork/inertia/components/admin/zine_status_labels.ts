import type { Data } from '@generated/data'

export const zineStatusLabels = {
  draft: 'zines.status.draft',
  active: 'zines.status.shared',
  unpublished: 'zines.status.unpublished',
  taken_down: 'zines.status.takenDown',
} as const satisfies Record<Data.Zine.Variants['forAdmin']['status'], string>

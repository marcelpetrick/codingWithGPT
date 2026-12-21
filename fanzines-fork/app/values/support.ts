export const SUPPORT_TOPICS = ['export', 'save', 'billing', 'bug', 'idea', 'other'] as const

export type SupportTopic = (typeof SUPPORT_TOPICS)[number]

export const SUPPORT_SOURCES = ['editor', 'pro', 'footer'] as const

export type SupportSource = (typeof SUPPORT_SOURCES)[number]

export const SUPPORT_TOPIC_SET: ReadonlySet<string> = new Set(SUPPORT_TOPICS)
export const SUPPORT_SOURCE_SET: ReadonlySet<string> = new Set(SUPPORT_SOURCES)

export const SUPPORT_TOPIC_LABELS: Record<SupportTopic, string> = {
  export: 'Printing, PDF & exports',
  save: 'Saving, backups & cloud drafts',
  billing: 'Fanzines Pro & billing',
  bug: 'Bug report',
  idea: 'Feedback or idea',
  other: 'Account, privacy & other',
}

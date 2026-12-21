import vine from '@vinejs/vine'

// PostHog returns positional rows. Check the column names before interpreting the numbers.
export const guestActivityValidator = vine.create({
  last_refresh: vine.date({ formats: ['iso8601'] }),
  columns: vine.tuple([
    vine.literal('editor_sessions'),
    vine.literal('editing_sessions'),
    vine.literal('images_imported'),
    vine.literal('file_exports'),
    vine.literal('median_images'),
    vine.literal('median_bytes'),
  ]),
  results: vine
    .array(
      vine.tuple([
        vine.number({ strict: true }).nonNegative().withoutDecimals(),
        vine.number({ strict: true }).nonNegative().withoutDecimals(),
        vine.number({ strict: true }).nonNegative().withoutDecimals(),
        vine.number({ strict: true }).nonNegative().withoutDecimals(),
        vine.number({ strict: true }).nonNegative().nullable(),
        vine.number({ strict: true }).nonNegative().nullable(),
      ])
    )
    .fixedLength(1),
})

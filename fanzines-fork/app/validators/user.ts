import vine from '@vinejs/vine'

export const makeAdminValidator = vine.create({
  email: vine.string().trim().toLowerCase().email(),
})

export const listAdminUsersValidator = vine.create({
  q: vine.string().trim().maxLength(254).optional(),
  page: vine.number().positive().withoutDecimals().optional(),
})

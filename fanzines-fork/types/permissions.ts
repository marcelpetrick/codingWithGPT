import type { permissions } from '#start/permissions'

export type PermissionKey = ReturnType<typeof permissions.keys>[number]

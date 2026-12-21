import { definePermissions } from '@adonisplus/permissions'

export const permissions = definePermissions({
  admin: {
    access: 'Access administrative features',
    moderateZines: 'Moderate and take down published fanzines',
  },
})

export type { PermissionKey } from '../types/permissions.js'

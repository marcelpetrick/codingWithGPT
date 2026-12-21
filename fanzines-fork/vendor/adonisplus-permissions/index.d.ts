/**
 * Local fork stub types for @adonisplus/permissions.
 * See FORK.md in the repository root.
 */

export type AnyConstructor = new (...args: any[]) => any

export interface RolesMixinOptions {
  roleModel: () => AnyConstructor
  pivotTable: string
}

export interface RolesMembers {
  hasRole(name: string): Promise<boolean>
  assignRole(role: any): Promise<void>
}

export interface PermissionMembers {
  syncPermissions(keys: string[] | string): Promise<void>
}

export interface AccessContract {
  allows(key: string): boolean
  permissions(): string[]
}

export type PermissionsGroups = Record<string, Record<string, string>>

/** Flattened dotted permission keys, for example 'admin.access'. */
export type DottedKeys<TGroups extends PermissionsGroups> = {
  [G in keyof TGroups & string]: {
    [K in keyof TGroups[G] & string]: `${G}.${K}`
  }[keyof TGroups[G] & string]
}[keyof TGroups & string]

export interface PermissionsRegistry<TGroups extends PermissionsGroups> {
  keys(): DottedKeys<TGroups>[]
  active(): DottedKeys<TGroups>[]
  getKey(key: string): string
  abilities(): Record<string, (user: any, ...args: any[]) => any>
  createAccessFor(user: any): Promise<AccessContract>
}

export function withRoles(
  options: RolesMixinOptions
): <T extends AnyConstructor>(Base: T) => T & (new (...args: any[]) => RolesMembers)

export function withPermissions(): <T extends AnyConstructor>(
  Base: T
) => T & (new (...args: any[]) => PermissionMembers)

export function definePermissions<TGroups extends PermissionsGroups>(
  groups: TGroups
): PermissionsRegistry<TGroups>

export function indexPermissions(): { run: (...args: any[]) => Promise<void> }

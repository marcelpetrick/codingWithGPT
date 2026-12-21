/**
 * Local fork stub for @adonisplus/permissions (the paid AdonisPlus package).
 *
 * Implements exactly the API surface the fanzines app uses:
 *   - withRoles({ roleModel, pivotTable })  -> User mixin: hasRole, assignRole
 *   - withPermissions()                      -> Role mixin: syncPermissions + a JSON
 *                                                prepared/consumed 'permissions' column
 *   - definePermissions(groups)               -> { keys, active, getKey, createAccessFor, abilities }
 *   - indexPermissions()                      -> no-op init hook
 *
 * Permission keys are flat dotted strings (for example 'admin.access').
 * Role permission lists are stored in the roles.permissions column as JSON text.
 * The stub never talks to plus.adonisjs.com or any other network service.
 * See FORK.md for the full list of fork changes.
 */
import db from '@adonisjs/lucid/services/db'

/** Shared binding, set by withRoles(). Used by hasRole/assignRole/createAccessFor. */
let binding = { roleModel: null, pivotTable: 'user_roles' }

function parsePermissionList(value) {
  if (Array.isArray(value)) return value.map((entry) => String(entry))
  if (typeof value === 'string' && value.trim() !== '') {
    try {
      const parsed = JSON.parse(value)
      return Array.isArray(parsed) ? parsed.map((entry) => String(entry)) : []
    } catch {
      return []
    }
  }
  return []
}

async function rawRows(sql, bindings) {
  const rows = await db.rawQuery(sql, bindings)
  if (Array.isArray(rows)) return rows
  if (rows && Array.isArray(rows.rows)) return rows.rows
  return []
}

function rolesTable() {
  const Role = binding.roleModel && binding.roleModel()
  if (!Role) return 'roles'
  // The app's Role class has no decorators, so it is not booted at import time.
  // Boot it explicitly; otherwise Role.table resolves through the prototype chain
  // to RoleSchema's generated name ('role_schemas').
  if (typeof Role.boot === 'function') Role.boot()
  return Role.table || 'roles'
}

export function withRoles(options) {
  const { roleModel, pivotTable = 'user_roles' } = options || {}
  binding = { roleModel, pivotTable }

  return function withRolesMixin(Base) {
    return class RolesMixin extends Base {
      /** True when this user holds the role with the given name. */
      async hasRole(name) {
        if (this.id === undefined || this.id === null) return false
        const rows = await rawRows(
          `SELECT 1 AS one FROM ${rolesTable()} AS r ` +
            `INNER JOIN ${pivotTable} AS ur ON ur.role_id = r.id ` +
            `WHERE r.name = ? AND ur.user_id = ?`,
          [name, this.id]
        )
        return rows.length > 0
      }

      /** Attach a role to this user. Idempotent. Accepts a role instance or a role name. */
      async assignRole(role) {
        if (this.id === undefined || this.id === null) {
          throw new Error('permissions fork stub: assignRole needs a persisted user')
        }
        let roleId
        if (role && typeof role === 'object' && role.id !== undefined) {
          roleId = role.id
        } else {
          const name = typeof role === 'string' ? role : role && role.name
          const rows = await rawRows(
            `SELECT id FROM ${rolesTable()} WHERE name = ?`,
            [name]
          )
          if (rows.length === 0) {
            throw new Error(`permissions fork stub: unknown role "${name}"`)
          }
          roleId = rows[0].id
        }
        const existing = await rawRows(
          `SELECT id FROM ${pivotTable} WHERE user_id = ? AND role_id = ?`,
          [this.id, roleId]
        )
        if (existing.length > 0) return
        await db.rawQuery(
          `INSERT INTO ${pivotTable} (user_id, role_id) VALUES (?, ?)`,
          [this.id, roleId]
        )
      }
    }
  }
}

export function withPermissions() {
  return function withPermissionsMixin(Base) {
    return class PermissionsMixin extends Base {
      /**
       * Re-register the 'permissions' column with JSON prepare/consume hooks, so that
       * arrays are stored as JSON text and read back as arrays. The generated schema
       * declares the column as string[], which matches this behaviour.
       *
       * The own-property guard is required: $addColumn triggers boot() again through
       * $getColumnAlias, so an unguarded $addColumn here would recurse forever.
       */
      static boot() {
        super.boot()
        if (!Object.prototype.hasOwnProperty.call(this, 'permissionsColumnRegistered')) {
          this.permissionsColumnRegistered = true
          this.$addColumn('permissions', {
            columnName: 'permissions',
            prepare: (value) => JSON.stringify(parsePermissionList(value)),
            consume: (value) => parsePermissionList(value),
          })
        }
      }

      /** Replace this role's permission keys and persist them. */
      async syncPermissions(keys) {
        const list = parsePermissionList(keys)
        this.permissions = list
        await this.save()
      }
    }
  }
}

export function definePermissions(groups) {
  const groupEntries = Object.entries(groups || {})
  const allKeys = groupEntries.flatMap(([group, permissions]) =>
    Object.keys(permissions || {}).map((key) => `${group}.${key}`)
  )
  const defined = new Set(allKeys)

  const registry = {
    /** All defined permission keys, in definition order. */
    keys() {
      return [...allKeys]
    },

    /** The keys an admin role gets. The stub grants every defined key. */
    active() {
      return [...allKeys]
    },

    /** Normalize a permission key. Unknown keys pass through unchanged. */
    getKey(key) {
      return defined.has(key) ? key : String(key)
    },

    /** Ability definitions for @adonisjs/bouncer, keyed by permission key. */
    abilities() {
      const out = {}
      for (const key of allKeys) {
        out[key] = async (user) => {
          if (!user) return false
          const access = await registry.createAccessFor(user)
          return access.allows(key)
        }
      }
      return out
    },

    /** Effective access for one user, derived from the user's roles. */
    async createAccessFor(user) {
      const granted = new Set()
      if (user && user.id !== undefined && user.id !== null) {
        const rows = await rawRows(
          `SELECT r.permissions AS permissions FROM ${rolesTable()} AS r ` +
            `INNER JOIN ${binding.pivotTable} AS ur ON ur.role_id = r.id ` +
            `WHERE ur.user_id = ?`,
          [user.id]
        )
        for (const row of rows) {
          for (const permission of parsePermissionList(row.permissions)) {
            granted.add(permission)
          }
        }
      }
      return {
        allows(key) {
          return granted.has(String(key))
        },
        permissions() {
          return [...granted]
        },
      }
    },
  }

  return registry
}

/**
 * Init hook placeholder. The assembler loads hooks as `{ run }` objects
 * (same shape as @adonisjs/bouncer's indexPolicies). The generated files in
 * .adonisjs/ are committed, so the stub regenerates nothing.
 */
export function indexPermissions() {
  return {
    run: async () => {},
  }
}
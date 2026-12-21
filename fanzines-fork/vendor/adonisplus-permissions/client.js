/**
 * Local fork stub for @adonisplus/permissions/client.
 * Browser-side permission check used by the Guard component.
 */

/**
 * True when the granted list satisfies the required list.
 * match === 'all' requires every key, otherwise any key is enough.
 */
export function hasAccess(granted, required, match) {
  const grantedList = Array.isArray(granted) ? granted.map((entry) => String(entry)) : []
  const requiredList = Array.isArray(required)
    ? required.map((entry) => String(entry))
    : [String(required)]
  if (requiredList.length === 0) return true
  return match === 'all'
    ? requiredList.every((key) => grantedList.includes(key))
    : requiredList.some((key) => grantedList.includes(key))
}

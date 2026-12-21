export function buildJsonHeaders(): Record<string, string> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  const match =
    typeof document !== 'undefined' ? document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/) : null
  if (match) headers['X-XSRF-TOKEN'] = decodeURIComponent(match[1])
  return headers
}

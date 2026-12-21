export type I18nParams = Record<string, string | number | boolean | null | undefined>

const pluralRulesCache = new Map<string, Intl.PluralRules>()
const numberFormatCache = new Map<string, Intl.NumberFormat>()

function getPluralRules(language: string): Intl.PluralRules {
  let rules = pluralRulesCache.get(language)
  if (!rules) {
    rules = new Intl.PluralRules(language)
    pluralRulesCache.set(language, rules)
  }
  return rules
}

function formatNumber(language: string, value: number): string {
  let formatter = numberFormatCache.get(language)
  if (!formatter) {
    formatter = new Intl.NumberFormat(language)
    numberFormatCache.set(language, formatter)
  }
  return formatter.format(value)
}

function parsePluralOptions(body: string): Record<string, string> {
  const options: Record<string, string> = {}
  let index = 0

  while (index < body.length) {
    while (index < body.length && /\s/.test(body[index])) index++
    const keyStart = index
    while (index < body.length && !/[\s{]/.test(body[index])) index++
    const selector = body.slice(keyStart, index)
    if (!selector) break

    while (index < body.length && /\s/.test(body[index])) index++
    if (body[index] !== '{') break
    index++

    let depth = 1
    const valueStart = index
    while (index < body.length && depth > 0) {
      if (body[index] === '{') depth++
      else if (body[index] === '}') depth--
      if (depth > 0) index++
    }

    options[selector] = body.slice(valueStart, index)
    index++
  }

  return options
}

function interpolateTemplate(
  template: string,
  language: string,
  params: I18nParams,
  pluralCount?: number
): string {
  let result = ''
  let index = 0

  while (index < template.length) {
    const ch = template[index]
    if (ch === '#' && pluralCount !== undefined) {
      result += formatNumber(language, pluralCount)
      index++
      continue
    }
    if (ch !== '{') {
      result += ch
      index++
      continue
    }

    let depth = 1
    let end = index + 1
    while (end < template.length && depth > 0) {
      if (template[end] === '{') depth++
      else if (template[end] === '}') depth--
      if (depth > 0) end++
    }

    if (depth !== 0) {
      result += template.slice(index)
      break
    }

    const expr = template.slice(index + 1, end)
    index = end + 1

    const pluralMatch = expr.match(/^\s*([^,\s]+)\s*,\s*plural\s*,([\s\S]+)$/)
    if (pluralMatch) {
      const varName = pluralMatch[1]
      const rawValue = Number(params[varName] ?? 0)
      const options = parsePluralOptions(pluralMatch[2])
      const exactKey = `=${rawValue}`
      const category = getPluralRules(language).select(rawValue)
      const chosen = options[exactKey] ?? options[category] ?? options.other ?? ''
      result += interpolateTemplate(chosen, language, params, rawValue)
      continue
    }

    const paramKey = expr.trim()
    const value = params[paramKey]
    result += value === undefined || value === null ? `{${paramKey}}` : String(value)
  }

  return result
}

export function formatI18nMessage(
  translations: Record<string, string>,
  language: string,
  key: string,
  data?: I18nParams | number
): string {
  const raw = translations[key]
  if (raw === undefined) return key

  if (data === undefined && !raw.includes('{')) {
    return raw
  }

  const params: I18nParams = typeof data === 'number' ? { count: data } : (data ?? {})
  return interpolateTemplate(raw, language, params)
}

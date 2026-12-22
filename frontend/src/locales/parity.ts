/** Helpers for the en/fr catalog parity spec (parity.spec.ts). */

export function flattenKeys(obj: unknown, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {}
  if (obj && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      const key = prefix ? `${prefix}.${k}` : k
      if (v && typeof v === 'object') Object.assign(out, flattenKeys(v, key))
      else out[key] = String(v)
    }
  }
  return out
}

/** Sorted, de-duplicated `{name}` placeholders of a message. */
export function placeholders(message: string): string[] {
  const found = new Set<string>()
  for (const m of message.matchAll(/\{\s*([^{}\s]+)\s*\}/g)) found.add(m[1])
  return [...found].sort()
}

/** Human-readable differences between two catalogs; empty when they match. */
export function compareLocales(en: unknown, fr: unknown): string[] {
  const a = flattenKeys(en)
  const b = flattenKeys(fr)
  const problems: string[] = []
  const missingInFr = Object.keys(a).filter((k) => !(k in b))
  const missingInEn = Object.keys(b).filter((k) => !(k in a))
  if (missingInFr.length) problems.push(`missing in fr: ${missingInFr.join(', ')}`)
  if (missingInEn.length) problems.push(`missing in en: ${missingInEn.join(', ')}`)
  for (const k of Object.keys(a)) {
    if (!(k in b)) continue
    if (placeholders(a[k]).join() !== placeholders(b[k]).join()) problems.push(`placeholder mismatch for ${k}`)
  }
  return problems
}

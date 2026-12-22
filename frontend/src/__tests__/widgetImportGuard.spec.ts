import { describe, it, expect } from 'vitest'
import { existsSync, readFileSync, readdirSync, statSync } from 'fs'
import { dirname, join, resolve, relative } from 'path'

// Guard: the embeddable widget bundle must never reach dashboard i18n
// (vue-i18n, src/i18n, src/locales). See Task 5 review.
// Type-only imports are erased at build time and are not followed.
const SRC = resolve(__dirname, '..')
const EXTS = ['', '.ts', '.vue', '.js', '/index.ts', '/index.js', '/index.vue']
const IMPORT_RE =
  /(?:import|export)\s+(?!type\s)(?:[^'"`;]*?\sfrom\s+)?['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (/\.(ts|vue|js)$/.test(name) && !/\.spec\.ts$/.test(name)) out.push(p)
  }
  return out
}

function resolveImport(from: string, spec: string): string | null {
  let base: string
  if (spec.startsWith('@/')) base = join(SRC, spec.slice(2))
  else if (spec.startsWith('.')) base = resolve(dirname(from), spec)
  else return null
  for (const ext of EXTS) {
    const p = base + ext
    if (existsSync(p) && statSync(p).isFile()) return p
  }
  return null
}

describe('widget import graph', () => {
  it('never reaches dashboard i18n, locales or vue-i18n', () => {
    const roots = [
      ...walk(join(SRC, 'webclient')),
      join(SRC, 'composables/useWidgetController.ts'),
    ]
    const seen = new Set<string>()
    const parent = new Map<string, string>()
    const bad: string[] = []
    const stack = [...roots]
    const chain = (f: string) => {
      const out: string[] = []
      for (let c: string | undefined = relative(SRC, f); c; c = parent.get(resolve(SRC, c))) out.push(c)
      return out.reverse().join(' -> ')
    }
    while (stack.length) {
      const file = stack.pop()!
      if (seen.has(file)) continue
      seen.add(file)
      const rel = relative(SRC, file)
      if (/(^|\/)(i18n|locales)\//.test(rel)) bad.push(`${rel} (reachable file) chain: ${chain(file)}`)
      const text = readFileSync(file, 'utf8')
      for (const m of text.matchAll(IMPORT_RE)) {
        const spec = m[1] ?? m[2]
        if (/^(vue-i18n|@intlify)/.test(spec)) bad.push(`${rel} imports ${spec} chain: ${chain(file)}`)
        const target = resolveImport(file, spec)
        if (target) {
          if (!parent.has(target)) parent.set(target, rel)
          stack.push(target)
        }
      }
    }
    expect(seen.size).toBeGreaterThan(20)
    expect(bad).toEqual([])
  })
})

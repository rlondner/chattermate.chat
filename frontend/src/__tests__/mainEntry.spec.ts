import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'

// The production build targets es2020 browsers, which have no top-level await:
// `await initI18n()` at module level made `vite build` fail.
describe('main.ts entry', () => {
  it('has no top-level await', () => {
    const source = readFileSync(resolve(__dirname, '../main.ts'), 'utf8')
    expect(source).not.toMatch(/^await\s/m)
    expect(source).toMatch(/async function start\(\)/)
  })
})

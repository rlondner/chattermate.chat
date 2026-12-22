import { describe, expect, it } from 'vitest'
import { aiSetupSubtitle } from '@/components/ai/aiSetupSubtitle'
import { config as i18nTestConfig } from '@vue/test-utils'
import { i18n } from '@/i18n'

i18nTestConfig.global.plugins = [...(i18nTestConfig.global.plugins ?? []), i18n]

describe('aiSetupSubtitle', () => {
  it('never mentions ChatterMate AI on a self-hosted install', () => {
    expect(aiSetupSubtitle(false, false)).not.toContain('ChatterMate AI')
    expect(aiSetupSubtitle(false, true)).not.toContain('ChatterMate AI')
  })

  it('says hosted agents run on ChatterMate AI by default', () => {
    expect(aiSetupSubtitle(true, false)).toContain('already run on ChatterMate AI')
  })

  it('does not claim ChatterMate AI once a hosted org saved its own model', () => {
    expect(aiSetupSubtitle(true, true)).not.toContain('already run')
  })
})

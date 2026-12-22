/**
 * The AI Configuration subtitle. Only hosted editions have ChatterMate AI, so a
 * self-hosted install is never told its agents "already run" on it.
 */
import { i18n } from '@/i18n'

export function aiSetupSubtitle(hosted: boolean, onOwnModel: boolean): string {
  if (!hosted) return i18n.global.t('aiSetup.setup.subtitle.selfHosted')
  if (onOwnModel) return i18n.global.t('aiSetup.setup.subtitle.ownModel')
  return i18n.global.t('aiSetup.setup.subtitle.default')
}

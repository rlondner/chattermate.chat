import { describe, it, expect, beforeEach } from 'vitest'
import { AxiosError } from 'axios'
import { applyLocale } from './index'
import { apiErrorMessage, DETAIL_KEYS } from './apiErrors'
import en from '@/locales/en/errors.json'
import fr from '@/locales/fr/errors.json'

function axiosError(status: number | undefined, detail?: unknown): AxiosError {
  const err = new AxiosError('Request failed')
  if (status !== undefined) {
    err.response = { status, data: detail === undefined ? {} : { detail } } as AxiosError['response']
  }
  return err
}

const lookup = (messages: unknown, key: string) =>
  key.replace(/^errors\./, '').split('.').reduce<any>((o, k) => o?.[k], messages)

describe('apiErrorMessage', () => {
  beforeEach(async () => {
    await applyLocale('en')
  })

  it('maps a known detail to French and leaves English unchanged', async () => {
    const err = axiosError(400, 'Incorrect current password')
    expect(apiErrorMessage(err, 'errors.fallback.tryAgain')).toBe('Incorrect current password')
    await applyLocale('fr')
    expect(apiErrorMessage(err, 'errors.fallback.tryAgain')).toBe('Mot de passe actuel incorrect')
  })

  it('uses the HTTP status message when there is no detail', async () => {
    await applyLocale('fr')
    for (const status of [401, 403, 404, 429, 500, 503]) {
      const key = status >= 500 ? 'errors.http.500' : `errors.http.${status}`
      expect(apiErrorMessage(axiosError(status), 'errors.fallback.tryAgain')).toBe(lookup(fr, key))
    }
    await applyLocale('en')
    expect(apiErrorMessage(axiosError(403), 'errors.fallback.tryAgain')).toBe(lookup(en, 'errors.http.403'))
  })

  it('returns an unknown detail as-is (accepted English exception)', async () => {
    await applyLocale('fr')
    expect(apiErrorMessage(axiosError(400, 'Some brand new backend message'), 'errors.fallback.tryAgain')).toBe(
      'Some brand new backend message',
    )
  })

  it('uses the fallback key for non-Axios errors and for errors without a status', async () => {
    await applyLocale('fr')
    expect(apiErrorMessage(new Error('boom'), 'errors.fallback.tryAgain')).toBe('Veuillez réessayer')
    expect(apiErrorMessage(axiosError(undefined), 'errors.fallback.tryAgain')).toBe('Veuillez réessayer')
    expect(apiErrorMessage(axiosError(400), 'errors.fallback.tryAgain')).toBe('Veuillez réessayer')
    expect(apiErrorMessage(undefined, 'errors.fallback.tryAgain')).toBe('Veuillez réessayer')
  })

  it('interpolates fallback params', async () => {
    await applyLocale('fr')
    expect(apiErrorMessage(new Error('x'), 'errors.fallback.connectChannel', { channel: 'Slack' })).toContain('Slack')
  })

  it('handles FastAPI validation arrays without rendering [object Object]', async () => {
    const err = axiosError(422, [{ loc: ['body', 'x'], msg: 'field required', type: 'missing' }])
    await applyLocale('fr')
    const message = apiErrorMessage(err, 'errors.fallback.tryAgain')
    expect(message).toBe(lookup(fr, 'errors.validation'))
    expect(message).not.toContain('[object')
    await applyLocale('en')
    expect(apiErrorMessage(err, 'errors.fallback.tryAgain')).toBe(lookup(en, 'errors.validation'))
  })

  it('reads string messages from object details', () => {
    expect(apiErrorMessage(axiosError(400, { error: 'Bad key', details: 'Key rejected' }), 'errors.fallback.tryAgain')).toBe(
      'Key rejected',
    )
  })

  it('every mapped detail points at a key present in en and fr', () => {
    expect(Object.keys(DETAIL_KEYS).length).toBeGreaterThanOrEqual(40)
    for (const [detail, key] of Object.entries(DETAIL_KEYS)) {
      expect(lookup(en, key), key).toBe(detail)
      expect(typeof lookup(fr, key), key).toBe('string')
    }
  })
})

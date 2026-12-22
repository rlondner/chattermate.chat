import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { ref } from 'vue'
import { applyLocale } from '@/i18n'
import type { User } from '@/types/user'

const planLimits = vi.fn()
vi.mock('@/utils/storage', () => ({ subscriptionStorage: { getPlanLimits: () => planLimits() } }))
const updateUserStatus = vi.fn()
vi.mock('@/services/users', () => ({ updateUserStatus: (...a: unknown[]) => updateUserStatus(...a) }))
vi.mock('@/services/user', () => ({ userService: { setCurrentUser: vi.fn() } }))
const toastError = vi.fn()
vi.mock('vue-sonner', () => ({ toast: { error: (...a: unknown[]) => toastError(...a) } }))
const deleteQueueItem = vi.fn()
vi.mock('@/services/knowledge', () => ({
  knowledgeService: { deleteQueueItem: (...a: unknown[]) => deleteQueueItem(...a) },
}))

import { useStagedSourceCap } from '@/composables/useStagedSourceCap'
import { useAgentStatus } from '@/composables/useAgentStatus'
import { useSourceRemoval } from '@/composables/useSourceRemoval'

const file = (name: string) => new File(['x'], name, { type: 'application/pdf' })

beforeEach(() => applyLocale('en'))
afterEach(() => applyLocale('en'))

describe('straggler composables in French', () => {
  it('names the plan cap with French singular/plural', async () => {
    await applyLocale('fr')
    planLimits.mockReturnValue({ maxKnowledgeSources: 3 })
    const room = useStagedSourceCap(ref(1), ref(['a']), ref([file('x'), file('y'), file('z')]))
    expect(room.fitToCap('files', 3)).toBe(
      'Votre offre inclut 3 sources de connaissances. Vous pouvez en choisir 2 au maximum.',
    )
    planLimits.mockReturnValue({ maxKnowledgeSources: 1 })
    const full = useStagedSourceCap(ref(1), ref(['a']), ref([]))
    expect(full.fitToCap('urls')).toBe('Votre offre inclut 1 source de connaissances, déjà utilisée.')
  })

  it('toasts a failed status change in the admin language', async () => {
    updateUserStatus.mockRejectedValue(new Error('x'))
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    const user = ref({ id: 1, is_online: false } as unknown as User)
    await applyLocale('fr')
    await useAgentStatus(user).setOnline(true)
    expect(toastError).toHaveBeenLastCalledWith('Impossible de modifier votre statut. Réessayez.')
    await applyLocale('en')
    await useAgentStatus(user).setOnline(true)
    expect(toastError).toHaveBeenLastCalledWith('Could not change your status. Try again.')
    err.mockRestore()
  })

  it('keeps a removal failure as state so it re-translates on a live switch', async () => {
    deleteQueueItem.mockRejectedValue(new Error('x'))
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { remove, removalError } = useSourceRemoval('a1', async () => {})
    await remove({ queueId: 7 } as never)
    expect(removalError.value).toBe("We couldn't remove that source. Try again in a moment.")
    await applyLocale('fr')
    expect(removalError.value).toBe('Impossible de supprimer cette source. Réessayez dans un instant.')
    err.mockRestore()
  })
})

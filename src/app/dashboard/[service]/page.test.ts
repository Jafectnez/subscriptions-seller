import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }))

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }))
vi.mock('next/navigation', () => ({
  redirect:  vi.fn((url: string) => { throw new Error(`REDIRECT:${url}`) }),
  notFound:  vi.fn(() => { throw new Error('NOT_FOUND') }),
}))
vi.mock('next/link',                              () => ({ default: () => null }))
vi.mock('@/components/grid/SubscriptionsGrid',    () => ({ default: () => null }))
vi.mock('@/components/grid/ServicePresenceAvatars', () => ({ default: () => null }))

import { createClient } from '@/lib/supabase/server'
import { redirect, notFound } from 'next/navigation'
import ServicePage from './page'

function makeSupabase({
  user          = null as { id: string } | null,
  profile       = null as { role: string } | null,
  serviceRecord = null as { id: string } | null,
  rows          = [] as unknown[],
} = {}) {
  // Chain is thenable so multi-.order() queries resolve correctly when awaited
  const chain = (resolveWith: unknown) => {
    const c: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'ilike', 'not', 'order', 'in']) {
      c[m] = vi.fn().mockReturnValue(c)
    }
    c.single = vi.fn().mockResolvedValue({ data: resolveWith })
    c.then = (resolve: (v: { data: unknown }) => void) => resolve({ data: resolveWith })
    return c
  }
  return {
    auth: { getUser: vi.fn().mockResolvedValue({ data: { user } }) },
    from: vi.fn().mockImplementation((table: string) => {
      if (table === 'user_profiles')    return chain(profile)
      if (table === 'services')         return chain(serviceRecord)
      if (table === 'subscriptions_view') return chain(rows)
      return chain(null)
    }),
  }
}

const params = Promise.resolve({ service: 'netflix' })

beforeEach(() => vi.clearAllMocks())

describe('ServicePage', () => {
  it('redirects to /login when there is no authenticated user', async () => {
    vi.mocked(createClient).mockResolvedValue(makeSupabase() as never)
    await expect(ServicePage({ params })).rejects.toThrow('REDIRECT:/login')
    expect(redirect).toHaveBeenCalledWith('/login')
  })

  it('calls notFound() when service slug does not match any service', async () => {
    vi.mocked(createClient).mockResolvedValue(
      makeSupabase({ user: { id: 'u1' }, profile: { role: 'vendedor' }, serviceRecord: null }) as never
    )
    await expect(ServicePage({ params })).rejects.toThrow('NOT_FOUND')
    expect(notFound).toHaveBeenCalled()
  })

  it('renders correctly for a valid service and vendedor role', async () => {
    vi.mocked(createClient).mockResolvedValue(
      makeSupabase({
        user: { id: 'u1' },
        profile: { role: 'vendedor' },
        serviceRecord: { id: 'svc-1' },
      }) as never
    )
    await expect(ServicePage({ params })).resolves.toBeDefined()
    expect(notFound).not.toHaveBeenCalled()
    expect(redirect).not.toHaveBeenCalled()
  })
})

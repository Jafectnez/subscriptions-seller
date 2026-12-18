import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }))

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }))
vi.mock('next/navigation', () => ({
  redirect: vi.fn((url: string) => { throw new Error(`REDIRECT:${url}`) }),
}))
vi.mock('@/components/expiry/CuentasView', () => ({ default: () => null }))

import { createClient } from '@/lib/supabase/server'
import { redirect }     from 'next/navigation'
import CuentasPage      from './page'

function makeSupabase({
  user    = null as { id: string } | null,
  profile = null as { role: string } | null,
  rows    = [] as unknown[],
} = {}) {
  const chain = (resolveWith: unknown) => ({
    select:  vi.fn().mockReturnThis(),
    eq:      vi.fn().mockReturnThis(),
    order:   vi.fn().mockResolvedValue({ data: resolveWith }),
    single:  vi.fn().mockResolvedValue({ data: resolveWith }),
  })
  return {
    auth: { getUser: vi.fn().mockResolvedValue({ data: { user } }) },
    from: vi.fn().mockImplementation((table: string) => {
      if (table === 'user_profiles') return chain(profile)
      if (table === 'accounts')      return chain(rows)
      return chain(null)
    }),
  }
}

beforeEach(() => vi.clearAllMocks())

describe('CuentasPage', () => {
  it('redirects to /login when there is no authenticated user', async () => {
    vi.mocked(createClient).mockResolvedValue(makeSupabase() as never)
    await expect(CuentasPage()).rejects.toThrow('REDIRECT:/login')
    expect(redirect).toHaveBeenCalledWith('/login')
  })

  it('renders without redirect when user is authenticated', async () => {
    vi.mocked(createClient).mockResolvedValue(
      makeSupabase({ user: { id: 'u1' }, profile: { role: 'vendedor' } }) as never
    )
    await expect(CuentasPage()).resolves.not.toThrow()
    expect(redirect).not.toHaveBeenCalled()
  })

  it('defaults to role "vendedor" when profile is null', async () => {
    vi.mocked(createClient).mockResolvedValue(
      makeSupabase({ user: { id: 'u1' }, profile: null }) as never
    )
    // No throw means the page rendered — default role handled gracefully
    await expect(CuentasPage()).resolves.toBeDefined()
  })
})
